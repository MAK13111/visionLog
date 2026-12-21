const mongoose = require('mongoose');

const stages = ['Submitted', 'Camera review', 'Meeting', 'Training', 'Demo', 'Dashboard ready'];
const historySchema = new mongoose.Schema({
  event: { type: String, required: true },
  note: String,
  at: { type: Date, default: Date.now },
}, { _id: false });

const noticeSchema = new mongoose.Schema({
  to: String,
  subject: String,
  text: String,
  attempts: { type: Number, default: 0 },
  nextAttemptAt: { type: Date, default: Date.now },
  lease: String,
  sentAt: Date,
});

const projectSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  customerName: { type: String, required: true },
  submissionId: { type: String, required: true },
  description: { type: String, required: true },
  photo: { type: Buffer, required: true, select: false },
  photoType: { type: String, required: true, select: false },
  stage: { type: String, enum: stages, default: stages[0] },
  history: [historySchema],
  outbox: { type: [noticeSchema], select: false },
  camera: {
    status: { type: String, enum: ['unshared', 'active', 'closed'], default: 'unshared' },
    revision: { type: Number, default: 0 },
    credentials: { type: String, select: false },
  },
}, { timestamps: true });

projectSchema.index({ owner: 1, submissionId: 1 }, { unique: true });
projectSchema.index({ 'outbox.nextAttemptAt': 1 });

module.exports = { Project: mongoose.model('Project', projectSchema), stages };
