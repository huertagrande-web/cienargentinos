// --- 1. CONFIGURACIÓN DEL SERVIDOR ---
const express = require('express');
const http = require('http');
const socketIo = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

const PORT = process.env.PORT || 3000;

app.use(express.static('public'));

// --- 2. DATOS DEL JUEGO ---
const gameData = [
    {
        question: "Nombrá algo que no puede faltar en un asado.",
        answers: [
            { display: "CARNE / PARRILLA", accepted: ["CARNE", "ASADO", "PARRILLA", "COSTILLAR", "VACIO", "CHINCHULIN"], score: 42 },
            { display: "CHORIZO / MORCILLA", accepted: ["CHORIZO", "CHORI", "MORCILLA"], score: 25 },
            { display: "FERNET", accepted: ["FERNET", "FERNE", "BRANCA"], score: 13 },
            { display: "VINO", accepted: ["VINO", "TINTO"], score: 9 },
            { display: "AMIGOS / FAMILIA", accepted: ["AMIGOS", "FAMILIA", "GENTE"], score: 6 },
            { display: "ENSALADA", accepted: ["ENSALADA", "ENSALADA MIXTA"], score: 5 }
        ]
    },
    // ... (agrega más preguntas aquí)
];

// --- 3. ESTADO DEL JUEGO ---
let timerInterval = null;
let gameState = {
    currentQuestionIndex: -1, // Empezar en -1 para forzar la carga inicial
    question: '',
    answers: [],
    revealedCount: 0,
    totalAnswers: 0,
    timeLeft: 60,
    isRoundActive: false,
};

function normalizeText(text) {
    if (!text) return "";
    return text.trim().toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

// --- 4. LÓGICA DEL JUEGO ---
function loadQuestion(index) {
    clearInterval(timerInterval); // Limpiar cualquier temporizador anterior

    const questionData = gameData[index];
    gameState.currentQuestionIndex = index;
    gameState.question = questionData.question;
    gameState.answers = questionData.answers.map(a => ({ ...a, revealed: false }));
    gameState.revealedCount = 0;
    gameState.totalAnswers = questionData.answers.length;
    gameState.timeLeft = 60;
    gameState.isRoundActive = true;
    
    console.log(`Cargando pregunta: ${gameState.question}`);
    
    // Iniciar nuevo temporizador
    timerInterval = setInterval(() => {
        gameState.timeLeft--;
        if (gameState.timeLeft <= 0) {
            clearInterval(timerInterval);
            gameState.isRoundActive = false;
            io.emit('timeUp');
            console.log('Se acabó el tiempo');
        }
        // Emitir el tiempo restante
        io.emit('timerUpdate', gameState.timeLeft);
    }, 1000);
}

// --- 5. MANEJO DE CONEXIONES (WEBSOCKETS) ---
io.on('connection', (socket) => {
    console.log('Nuevo cliente conectado:', socket.id);
    
    // Si el juego no ha comenzado, inícialo
    if (gameState.currentQuestionIndex === -1) {
        loadQuestion(0);
    }
    io.emit('updateState', gameState);

    socket.on('submitAnswer', (answer) => {
        if (!gameState.isRoundActive) return; // No aceptar respuestas si la ronda terminó

        const userInput = normalizeText(answer);
        let found = false;

        gameState.answers.forEach((ans) => {
            if (!ans.revealed && ans.accepted.includes(userInput)) {
                ans.revealed = true;
                gameState.revealedCount++;
                found = true;
            }
        });

        if (found) {
            io.emit('updateState', gameState);
            socket.emit('feedback', { correct: true, msg: '¡Correcto!' });
        } else {
            socket.emit('feedback', { correct: false, msg: 'Incorrecto...' });
        }
    });

    socket.on('nextQuestion', () => {
        let nextIndex = gameState.currentQuestionIndex + 1;
        if (nextIndex >= gameData.length) {
            nextIndex = 0;
        }
        loadQuestion(nextIndex);
        io.emit('updateState', gameState);
    });

    socket.on('disconnect', () => {
        console.log('Cliente desconectado:', socket.id);
    });
});

server.listen(PORT, () => {
    console.log(`Servidor escuchando en el puerto ${PORT}`);
});
