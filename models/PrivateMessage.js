const mongoose = require('mongoose');

const PrivateMessageSchema = new mongoose.Schema({
  from: { type: String, required: true },
  to: { type: String, required: true },
  message: { type: String, required: true }, // encrypted
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('PrivateMessage', PrivateMessageSchema);
