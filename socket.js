const bcrypt = require('bcryptjs');
const User = require('./models/User');
const PrivateMessage = require('./models/PrivateMessage');
const RoomMessage = require('./models/RoomMessage');
const { encrypt, decrypt } = require('./utils/crypto');

const online = new Map(); // username -> socket.id

module.exports = function setupSocket(io) {
  io.on('connection', (socket) => {
    console.log('New socket connected:', socket.id);

    // Register
    socket.on('register', async ({ username, password }, cb) => {
      try {
        const existing = await User.findOne({ username });
        if (existing) return cb({ ok: false, error: 'Username taken' });
        const hash = await bcrypt.hash(password, 10);
        await User.create({ username, passwordHash: hash });
        cb({ ok: true });
      } catch (err) {
        console.error(err);
        cb({ ok: false, error: 'Server error' });
      }
    });

    // Login
    socket.on('login', async ({ username, password }, cb) => {
      try {
        const user = await User.findOne({ username });
        if (!user) return cb({ ok: false, error: 'Invalid credentials' });
        const match = await bcrypt.compare(password, user.passwordHash);
        if (!match) return cb({ ok: false, error: 'Invalid credentials' });

        socket.data.username = username;
        online.set(username, socket.id);
        console.log(username, 'logged in');
        cb({ ok: true });
      } catch (err) {
        cb({ ok: false, error: 'Server error' });
      }
    });

    // Private message
    socket.on('private_message', async ({ to, text }, cb) => {
      const from = socket.data.username;
      if (!from) return cb({ ok: false, error: 'Not logged in' });

      const encrypted = encrypt(text);
      await PrivateMessage.create({ from, to, message: encrypted });

      const toSocketId = online.get(to);
      if (toSocketId && toSocketId !== socket.id) {
        io.to(toSocketId).emit('private_message', { from, to, text, createdAt: new Date() });
      }

      // Emit to sender separately if needed
      socket.emit('private_message', { from, to, text, createdAt: new Date() });

      cb({ ok: true });
    });

    // Join room
    socket.on('join_room', (room, cb) => {
      socket.join(room);
      cb?.({ ok: true });
    });

    // Room message
    socket.on('room_message', async ({ room, text }, cb) => {
      const from = socket.data.username;
      if (!from) return cb({ ok: false, error: 'Not logged in' });

      const encrypted = encrypt(text);
      await RoomMessage.create({ room, from, message: encrypted });

      // Emit to all in room except sender to avoid duplicate
      socket.to(room).emit('room_message', { room, from, text, createdAt: new Date() });

      // Emit to sender separately
      socket.emit('room_message', { room, from, text, createdAt: new Date() });

      cb({ ok: true });
    });

    // Get history
    socket.on('get_history', async ({ type, target }, cb) => {
      try {
        let result = [];
        if (type === 'private') {
          const from = socket.data.username;
          const to = target;
          const items = await PrivateMessage.find({
            $or: [{ from, to }, { from: to, to: from }]
          }).sort({ createdAt: 1 }).limit(100);
          result = items.map(m => ({
            from: m.from,
            to: m.to,
            text: decrypt(m.message),
            createdAt: m.createdAt
          }));
        } else if (type === 'room') {
          const room = target;
          const items = await RoomMessage.find({ room }).sort({ createdAt: 1 }).limit(100);
          result = items.map(m => ({
            from: m.from,
            room: m.room,
            text: decrypt(m.message),
            createdAt: m.createdAt
          }));
        }
        cb({ ok: true, messages: result });
      } catch (err) {
        console.error(err);
        cb({ ok: false, error: 'History error' });
      }
    });

    // Disconnect
    socket.on('disconnect', () => {
      if (socket.data.username) {
        online.delete(socket.data.username);
        console.log(socket.data.username, 'disconnected');
      }
    });
  });
};
