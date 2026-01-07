const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// Serve static files from 'public' directory
app.use(express.static(path.join(__dirname, 'public')));

// Room management
// Key: roomCode
// Value: { teacher: socketId, student: socketId }
const rooms = new Map();

io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    socket.on('create-room', (roomCode) => {
        if (rooms.has(roomCode)) {
            socket.emit('error', 'Room already exists');
            return;
        }

        // Room is available
        rooms.set(roomCode, { teacher: socket.id, student: null });
        socket.join(roomCode);
        socket.isTeacher = true; // Tag socket for cleanup
        socket.roomCode = roomCode;

        socket.emit('room-created', roomCode);
        console.log(`Room created: ${roomCode} by ${socket.id}`);
    });

    socket.on('join-room', (roomCode) => {
        const room = rooms.get(roomCode);

        if (!room) {
            socket.emit('error', 'Room not found');
            return;
        }

        if (room.student) {
            socket.emit('error', 'Room is full');
            return;
        }

        // Join room
        room.student = socket.id;
        socket.join(roomCode);
        socket.isTeacher = false;
        socket.roomCode = roomCode;

        // Notify teacher that student joined
        io.to(room.teacher).emit('student-joined', socket.id);

        console.log(`Student ${socket.id} joined room ${roomCode}`);
    });

    // Signaling events
    socket.on('offer', (data) => {
        socket.to(data.to).emit('offer', { from: socket.id, sdp: data.sdp });
    });

    socket.on('answer', (data) => {
        socket.to(data.to).emit('answer', { from: socket.id, sdp: data.sdp });
    });

    socket.on('ice-candidate', (data) => {
        socket.to(data.to).emit('ice-candidate', { from: socket.id, candidate: data.candidate });
    });

    socket.on('room-closed', () => {
        const roomCode = socket.roomCode;
        if (roomCode && rooms.has(roomCode)) {
            const room = rooms.get(roomCode);
            if (socket.id === room.teacher) {
                closeRoom(roomCode);
            }
        }
    });

    socket.on('disconnect', () => {
        const roomCode = socket.roomCode;
        if (roomCode && rooms.has(roomCode)) {
            const room = rooms.get(roomCode);

            if (socket.isTeacher) {
                // Teacher disconnected -> destroy room
                console.log(`Teacher disconnected from ${roomCode}`);
                closeRoom(roomCode);
            } else {
                // Student disconnected -> notify teacher
                if (socket.id === room.student) {
                    console.log(`Student disconnected from ${roomCode}`);
                    room.student = null;
                    if (room.teacher) {
                        io.to(room.teacher).emit('student-left', socket.id);
                    }
                }
            }
        }
    });

    function closeRoom(roomCode) {
        console.log(`Closing room ${roomCode}`);
        io.to(roomCode).emit('room-closed'); // Notify everyone in room
        io.socketsLeave(roomCode); // Force everyone out of socket room
        rooms.delete(roomCode);
    }
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
