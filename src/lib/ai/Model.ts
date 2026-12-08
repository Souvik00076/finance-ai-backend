import { ChatOpenAI } from "@langchain/openai";
export class Model {
  private static instance: Model;
  private llmInstance: ChatOpenAI;
  private constructor() {
    this.llmInstance = new ChatOpenAI({
      model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
      configuration: {
        baseURL: "https://api.groq.com/openai/v1",
        apiKey: process.env.GROQ_API_KEY!,
      },
      streaming: false,
      timeout: 30000,
      // Groq JSON mode: guarantees a JSON object, so the prompt needs no output-format section.
      // AI_JSON_MODE=off disables it (e.g. for a model that doesn't support it).
      ...(process.env.AI_JSON_MODE === "off"
        ? {}
        : { modelKwargs: { response_format: { type: "json_object" } } }),
    });
  }

  public static getInstance(): Model {
    if (!Model.instance) {
      Model.instance = new Model();
    }
    return Model.instance;
  }

  public getChatInstance(): ChatOpenAI {
    return this.llmInstance;
  }
}
