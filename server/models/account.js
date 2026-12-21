const mongoose = require('mongoose');

const accountSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true },
  mobile: String,
  username: { type: String, required: true, unique: true },
  passwordHash: String,
  emailVerifiedAt: Date,
  localRegistration: Boolean,
}, { timestamps: true });

const challengeSchema = new mongoose.Schema({
  _id: String,
  email: String,
  mode: String,
  digest: String,
  username: String,
  mobile: String,
  passwordHash: String,
  attempts: { type: Number, default: 0 },
  expiresAt: { type: Date, expires: 0 },
});

const sessionSchema = new mongoose.Schema({
  _id: String,
  role: { type: String, enum: ['customer', 'staff'] },
  customerId: mongoose.Schema.Types.ObjectId,
  username: String,
  localRegistration: Boolean,
  expiresAt: { type: Date, expires: 0 },
});

module.exports = {
  Account: mongoose.model('Account', accountSchema),
  Challenge: mongoose.model('Challenge', challengeSchema),
  Session: mongoose.model('Session', sessionSchema),
};
