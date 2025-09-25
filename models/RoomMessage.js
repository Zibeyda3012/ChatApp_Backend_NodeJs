const mongoose = require('mongoose');

const RoomMessageSchema = new mongoose.Schema({
  room: { type: String, required: true },
  from: { type: String, required: true },
  message: { type: String, required: true }, // encrypted
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('RoomMessage', RoomMessageSchema);
