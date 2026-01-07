const urlParams = new URLSearchParams(window.location.search);
const roomCode = urlParams.get('room');
const remoteVideo = document.getElementById('remoteVideo');

if (!roomCode) {
    alert('No room code provided');
    window.location.href = '/';
}

const socket = io();
let peerConnection;

const rtcConfig = {
    iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
    ]
};

socket.on('connect', () => {
    socket.emit('join-room', roomCode);
});

socket.on('error', (msg) => {
    alert(msg);
    window.location.href = '/';
});

socket.on('room-closed', () => {
    alert('Teacher ended the session');
    window.location.href = '/';
});

socket.on('offer', async (data) => {
    peerConnection = new RTCPeerConnection(rtcConfig);

    peerConnection.ontrack = (event) => {
        remoteVideo.srcObject = event.streams[0];
    };

    peerConnection.onicecandidate = (event) => {
        if (event.candidate) {
            socket.emit('ice-candidate', {
                to: data.from, // Send back to teacher
                candidate: event.candidate
            });
        }
    };

    await peerConnection.setRemoteDescription(data.sdp);
    const answer = await peerConnection.createAnswer();
    await peerConnection.setLocalDescription(answer);

    socket.emit('answer', {
        to: data.from,
        sdp: answer
    });
});

socket.on('ice-candidate', (data) => {
    if (peerConnection) {
        peerConnection.addIceCandidate(data.candidate);
    }
});
