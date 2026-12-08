import { NextFunction, Request, Response } from "express";
import { IPost } from "./controller.base";
import { handleAiPublish } from "../broker/borker.publisher.AiPublisher";
import { sendTelegramMessage } from "../utils/utils.telegram";
import { handleProjectCommand, replyToUser } from "../services/services.projects";


export class WebhookController implements IPost {
  constructor() {
    this.post = this.post.bind(this);
  }

  async post(req: Request, res: Response, next: NextFunction) {
    try {
      const data = req.body;
      const channel_type = req.channel_type;
      const aiData = {
        Body: '',
        From: '',
        created_at: Date.now(),
        origin: channel_type
      }
      if (channel_type === 'whatsapp') {
        aiData.Body = data.Body;
        aiData.From = data.From;
      }
      if (channel_type === 'telegram') {
        if (!data.message.text) {
          res.json({ message: "Ok" })
          return
        }

        const msg: string = data.message.text;
        aiData.Body = msg;
        aiData.From = String(data.message.from.id);
        console.log(msg);
        if (msg.toLowerCase() === '/start') {
          console.log(msg)
          await sendTelegramMessage(
            data.message.from.id,
            `Welcome to Spendly! 🎉
            Your Chat ID: ${aiData.From}`
          );
          await sendTelegramMessage(
            data.message.from.id,
            `💡 How to log expenses:
      Just send messages like:
        - "Spent 200 on groceries"
        - "Paid 500 rent"
        - "Coffee 150"
        - "Uber 300"
      Spendly will automatically track them for you. 💸

      📁 Projects (trips, construction, ...):
        - "start project Goa Trip" → new expenses go to it
        - "stop project" → back to normal
        - "#goatrip lunch 300" → tag a single expense
        - "projects" → list your projects
      You're all set! 🚀`
          )
          res.json({ message: "Ok" });
          return;
        }
      }
      // Project commands ("start project X", "stop project", "projects") are handled here,
      // synchronously, so they take effect before any later message is analysed.
      if (aiData.Body && aiData.From) {
        const channel = { origin: aiData.origin, from: aiData.From };
        const reply = await handleProjectCommand(channel, aiData.Body);
        if (reply !== null) {
          await replyToUser(channel, reply);
          res.json({ message: "OK" });
          return;
        }
      }
      if (aiData.Body.length <= 3000) {
        await handleAiPublish(aiData);
      }
      res.json({ message: "OK" })
    } catch (error) {
      console.log(error);
      next(error);
    }
  }
}
