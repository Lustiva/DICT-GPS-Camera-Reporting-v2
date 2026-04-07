const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    role: {
      type: String,
      enum: ["ADMIN", "EMPLOYEE"],
      required: true,
    },
    employeeNo: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    cpNumber: { type: String, default: "", trim: true },
    position: { type: String, default: "", trim: true },
    projects: { type: String, default: "", trim: true },
    branch: { type: String, default: "", trim: true },
    /** Public URL path served from /uploads (e.g. /uploads/profile-....jpg) */
    profileImageUrl: { type: String, default: "", trim: true },
    status: {
      type: String,
      enum: ["ACTIVE", "INACTIVE"],
      default: "ACTIVE",
    },
    passwordHash: { type: String, required: true },
    theme: {
      type: String,
      enum: ["light", "dark"],
      default: "light",
    },
    /** Only for role ADMIN. SYSTEM = full access; PROJECT = limited to adminProjectIds. */
    adminScope: {
      type: String,
      enum: ["SYSTEM", "PROJECT"],
      default: "SYSTEM",
    },
    adminProjectIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Project" }],
      default: [],
    },
    pendingEmail: { type: String, default: "" },
    emailVerificationCode: { type: String, default: "" },
    emailVerificationExpires: { type: Date, default: null },
    /** SHA-256 hex of raw reset token; cleared after successful reset */
    passwordResetTokenHash: { type: String, default: "" },
    passwordResetExpires: { type: Date, default: null },
    /** Capture IDs this admin has marked as viewed (notifications). */
    viewedCaptureIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Capture" }],
      default: [],
      select: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform(doc, ret) {
        ret.id = ret._id;
        delete ret._id;
        delete ret.__v;
      },
    },
    toObject: {
      virtuals: true,
      transform(doc, ret) {
        ret.id = ret._id;
        delete ret._id;
        delete ret.__v;
      },
    },
  }
);

module.exports = mongoose.model("User", userSchema);
