const mongoose = require("mongoose");

const BRANCHES = ["DICT Cauayan", "DICT Santiago", "DICT Tuguegarao"];

const projectSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    branch: {
      type: String,
      required: true,
      enum: BRANCHES,
      trim: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: false,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

projectSchema.index({ name: 1, branch: 1 }, { unique: true });

projectSchema.set("toJSON", {
  transform: (_, ret) => {
    ret.id = ret._id.toString();
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model("Project", projectSchema);

