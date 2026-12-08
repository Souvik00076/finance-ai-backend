import { Project, projectSlug, IProject } from "../schemas/schema.Project";
import { User, IUser } from "../schemas/user";
import { sendTelegramMessage } from "../utils/utils.telegram";

/**
 * Projects are handled entirely in code — the LLM never sees them, so they cost no tokens.
 *
 * Chat usage:
 *   "#construction cement 4500"   → tag one expense
 *   "start project Goa Trip"      → active mode: untagged expenses go to Goa Trip (creates it if needed)
 *   "stop project"                → turn active mode off
 *   "projects"                    → list projects
 */

export type Channel = { origin: string; from: string };

export const findUser = ({ origin, from }: Channel) =>
  User.findOne(origin === "telegram" ? { telegram_id: from } : { phone: from });

/** Replies to the user. Only Telegram can reply from here; WhatsApp is logged. */
export async function replyToUser({ origin, from }: Channel, text: string) {
  if (origin === "telegram") {
    await sendTelegramMessage(from, text);
  } else {
    console.log(`[projects] (no ${origin} reply channel) ${from}: ${text}`);
  }
}

// ───────────────────────── #tag ─────────────────────────

// Must start with a letter, so "#2 seats 500" isn't read as a tag.
const TAG_RE = /(^|\s)#(\p{L}[\p{L}\p{N}_-]*)/u;

/** Finds the first "#tag" and returns the message without it. */
export function extractProjectTag(text: string): { tag: string | null; text: string } {
  const m = TAG_RE.exec(text);
  if (!m) return { tag: null, text };
  const stripped = (text.slice(0, m.index) + m[1] + text.slice(m.index + m[0].length)).replace(/[ \t]{2,}/g, " ").trim();
  return { tag: m[2], text: stripped };
}

export type ProjectResolution = {
  text: string;                       // message to send to the LLM (tag removed)
  project: IProject | null;           // project the expense goes to, if any
  unknownTag: string | null;          // "#xyz" that matched no project
  via: "tag" | "active" | null;
};

/**
 * Decides which project an incoming message's expense belongs to:
 * an explicit "#tag" wins, otherwise the user's active project.
 */
export async function resolveProject(channel: Channel, body: string): Promise<ProjectResolution> {
  const { tag, text } = extractProjectTag(body);
  const user = await findUser(channel);
  if (!user) return { text, project: null, unknownTag: null, via: null };

  if (tag) {
    const project = await Project.findOne({ user_id: user._id, slug: projectSlug(tag), archived: false });
    if (project) return { text, project, unknownTag: null, via: "tag" };
    return { text, project: null, unknownTag: tag, via: null };
  }

  if (user.active_project_id) {
    const project = await Project.findOne({ _id: user.active_project_id, user_id: user._id, archived: false });
    if (project) return { text, project, unknownTag: null, via: "active" };
  }
  return { text, project: null, unknownTag: null, via: null };
}

// ───────────────────────── commands ─────────────────────────

const START_RE = /^\/?(?:start|use|switch(?:\s+to)?)\s+project\s+#?(.+)$/i;
const STOP_RE = /^\/?(?:stop|end|exit|close)\s+project$/i;
const LIST_RE = /^\/?projects$/i;

const MAX_NAME = 60;

async function listProjects(user: IUser): Promise<string> {
  const projects = await Project.find({ user_id: user._id, archived: false }).sort({ created_at: 1 });
  if (projects.length === 0) return 'No projects yet. Send "start project <name>" to create one.';
  const active = user.active_project_id?.toString();
  const lines = projects.map((p) => `${p._id.toString() === active ? "▶" : "•"} ${p.name}  (#${p.slug})`);
  return `📁 Your projects:\n${lines.join("\n")}${active ? "\n\n▶ = active" : ""}`;
}

async function startProject(user: IUser, rawName: string): Promise<string> {
  const name = rawName.trim().slice(0, MAX_NAME);
  const slug = projectSlug(name);
  if (!slug) return "Project name needs at least one letter or number.";

  let project = await Project.findOne({ user_id: user._id, slug });
  let created = false;
  if (!project) {
    try {
      project = await Project.create({ user_id: user._id, name, slug });
      created = true;
    } catch (err: any) {
      if (err?.code !== 11000) throw err;
      project = await Project.findOne({ user_id: user._id, slug }); // created concurrently
    }
  } else if (project.archived) {
    project.archived = false;
    await project.save();
  }
  if (!project) return "Couldn't start that project, please try again.";

  await User.updateOne({ _id: user._id }, { $set: { active_project_id: project._id } });
  return `${created ? "🆕 Created" : "▶ Started"} project "${project.name}".\nNew expenses go to it until you send "stop project". Tag one-offs with #${project.slug}.`;
}

async function stopProject(user: IUser): Promise<string> {
  if (!user.active_project_id) return "No project is active.";
  const project = await Project.findById(user.active_project_id);
  await User.updateOne({ _id: user._id }, { $set: { active_project_id: null } });
  return `⏹ Stopped${project ? ` "${project.name}"` : " the active project"}. New expenses are no longer added to a project.`;
}

/**
 * Handles a project command. Returns the reply if the message was a command,
 * or null if it's an ordinary message that should go on to the LLM.
 */
export async function handleProjectCommand(channel: Channel, body: string): Promise<string | null> {
  const text = body.trim();
  const start = START_RE.exec(text);
  const isStop = STOP_RE.test(text);
  const isList = LIST_RE.test(text);
  if (!start && !isStop && !isList) return null;

  const user = await findUser(channel);
  if (!user) return "Link this chat to your Spendly account in Settings first.";

  if (start) return startProject(user, start[1]);
  if (isStop) return stopProject(user);
  return listProjects(user);
}
