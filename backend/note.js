const mongoose = require("mongoose");
const actionItemSchema = new mongoose.Schema(
  {
    task: {
      type: String,
      default: "",
      trim: true,
    },
    owner: {
      type: String,
      default: "Not specified",
      trim: true,
    },
    dueDate: {
      type: String,
      default: "Not specified",
      trim: true,
    },
    completed: {
      type: Boolean,
      default: false,
    },
  },
  { _id: false }
);

const noteSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
    },

    content: {
      type: String,
      required: true,
    },

    summary: {
      type: String,
      default: "",
    },

    decisions: {
      type: [String],
      default: [],
    },

    actionItems: {
      type: [actionItemSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("Note", noteSchema);