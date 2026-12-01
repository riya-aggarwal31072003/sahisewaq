import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema(
  {
    tokenId: { type: mongoose.Schema.Types.ObjectId, ref: "Token" },
    tokenNo: String,
    type: { type: String, enum: ["confirmation", "turn-near", "called", "delay"], required: true },
    channel: { type: String, enum: ["email", "sms"], required: true },
    to: String,
    subject: String,
    message: String,
    status: { type: String, enum: ["sent", "simulated", "failed"], required: true },
    previewUrl: String,
    error: String,
  },
  { timestamps: true }
);
notificationSchema.index({ createdAt: -1 });
export default mongoose.model("Notification", notificationSchema);