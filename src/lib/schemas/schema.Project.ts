import mongoose, { Document, Schema, Types } from "mongoose";

/**
 * A project groups expenses that belong together (e.g. "Construction", "Goa Trip").
 * Shared with finance-ai-api (app/models/project.py) — keep the two in step.
 * An expense is in at most one project (user_datas.project_id). Projects have no dates.
 */
export type TProject = {
  user_id: Types.ObjectId;
  name: string;
  slug: string;            // lowercase letters/digits only, used to match "#tag"
  budget: number | null;   // optional, set from the UI
  archived: boolean;       // archived projects are not matched by #tag
};

export interface IProject extends TProject, Document { }

const projectSchema = new Schema<IProject>({
  user_id: { type: Schema.Types.ObjectId, required: true },
  name: { type: String, required: true, trim: true },
  slug: { type: String, required: true },
  budget: { type: Number, default: null },
  archived: { type: Boolean, default: false },
}, {
  timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
});

projectSchema.index({ user_id: 1, slug: 1 }, { unique: true });

export const Project = mongoose.model<IProject>("project", projectSchema, "projects");

/** "Goa Trip" / "#goa-trip" / "GoaTrip" → "goatrip". */
export function projectSlug(name: string): string {
  return name.normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}
