const urlParams = new URLSearchParams(window.location.search);
const roomCode = urlParams.get('room');
const displayRoomCode = document.getElementById('displayRoomCode');
const endShareBtn = document.getElementById('endShareBtn');
const statusDiv = document.getElementById('status');

if (!roomCode) {
    alert('No room code provided');
    window.location.href = '/';
}

displayRoomCode.textContent = roomCode;

const socket = io();
let localStream;
let peerConnection; // Single student 1-on-1
let currentStudentId = null;

const rtcConfig = {
    iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
    ]
};

socket.on('connect', () => {
    socket.emit('create-room', roomCode);
});

socket.on('room-created', () => {
    statusDiv.textContent = 'Room created. Starting screen share...';
    startScreenShare();
});

socket.on('error', (msg) => {
    alert(msg);
    window.location.href = '/';
});

socket.on('student-joined', (studentId) => {
    statusDiv.textContent = `Student joined. Connecting...`;
    currentStudentId = studentId;
    initiateConnection(studentId);
});

socket.on('answer', (data) => {
    if (peerConnection) {
        peerConnection.setRemoteDescription(data.sdp);
    }
});

socket.on('ice-candidate', (data) => {
    if (peerConnection) {
        peerConnection.addIceCandidate(data.candidate);
    }
});

socket.on('student-left', (studentId) => {
    if (studentId === currentStudentId) {
        statusDiv.textContent = 'Student disconnected. Waiting for student...';
        if (peerConnection) {
            peerConnection.close();
            peerConnection = null;
        }
        currentStudentId = null;
    }
});

async function startScreenShare() {
    try {
        localStream = await navigator.mediaDevices.getDisplayMedia({
            video: true,
            audio: false
        });

        localStream.getVideoTracks()[0].onended = () => {
            endSharing();
        };

        statusDiv.textContent = 'Screen sharing active. Waiting for student...';
    } catch (err) {
        console.error('Error getting display media:', err);
        alert('Could not start screen sharing. Please allow permission.');
        window.location.href = '/';
    }
}

async function initiateConnection(studentId) {
    peerConnection = new RTCPeerConnection(rtcConfig);

    // Add tracks
    localStream.getTracks().forEach(track => peerConnection.addTrack(track, localStream));

    // ICE candidates
    peerConnection.onicecandidate = (event) => {
        if (event.candidate) {
            socket.emit('ice-candidate', {
                to: studentId,
                candidate: event.candidate
            });
        }
    };

    // Create Offer
    const offer = await peerConnection.createOffer();
    await peerConnection.setLocalDescription(offer);

    socket.emit('offer', {
        to: studentId,
        sdp: offer
    });
}

function endSharing() {
    socket.emit('room-closed');
    if (localStream) {
        localStream.getTracks().forEach(track => track.stop());
    }
    if (peerConnection) {
        peerConnection.close();
    }
    window.location.href = '/';
}

endShareBtn.onclick = endSharing;
