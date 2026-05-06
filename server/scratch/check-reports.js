const path = require("path");
const dotenv = require("dotenv");
const mongoose = require("mongoose");

dotenv.config({ path: path.join(__dirname, "..", ".env") });

const Capture = require("../src/models/Capture");
const User = require("../src/models/User");

async function run() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log("Connected!");

  const unassigned = await Capture.find({ projectName: "No Active Project" })
    .select("projectName employeeId capturedAt address")
    .sort({ capturedAt: -1 })
    .lean();

  for (const c of unassigned) {
    const emp = await User.findById(c.employeeId).select("fullName projects").lean();
    console.log({
      captureId: c._id,
      capturedAt: c.capturedAt,
      address: c.address,
      submittedBy: emp?.fullName || "Unknown",
      employeeCurrentProject: emp?.projects || "(none)",
    });
  }

  await mongoose.disconnect();
}

run().catch(err => { console.error(err); process.exit(1); });
