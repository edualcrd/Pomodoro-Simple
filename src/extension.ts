import * as vscode from 'vscode';

// --- VARIABLES GLOBALES ---
let myStatusBarItem: vscode.StatusBarItem;
let interval: NodeJS.Timeout | undefined;
let isPaused = false;
let secondsLeft = 0;
let totalSeconds = 0;
let currentMode: 'TRABAJO' | 'DESCANSO' | 'PARADO' = 'PARADO';
let currentTaskName = '';

// --- ACTIVACIÓN ---
export function activate(context: vscode.ExtensionContext) {
    
    // Comando del Menú Principal
    let menuCommand = vscode.commands.registerCommand('simple-pomodoro.menu', async () => {
        const action = await vscode.window.showQuickPick(
            [
                'Iniciar Trabajo', 
                'Iniciar Descanso', 
                'Pausar/Reanudar', 
                'Detener', 
                'Configurar Tiempos' // Opción de configuración
            ], 
            { placeHolder: 'Control del Pomodoro' }
        );

        // Lógica de selección
        if (action === 'Iniciar Trabajo') { 
            const task = await vscode.window.showInputBox({
                placeHolder: 'Ej: Arreglar bug del login',
                prompt: '¿En qué vas a trabajar?'
            });
            currentTaskName = task || 'Work';
            startTimer('TRABAJO'); 
        }
        
        if (action === 'Iniciar Descanso') { startTimer('DESCANSO'); }
        if (action === 'Pausar/Reanudar') { togglePause(); }
        if (action === 'Detener') { stopTimer(); }
        
        // AQUÍ ESTABA EL PROBLEMA: Conectamos la opción con la función
        if (action === '⚙️ Configurar Tiempos') { configureTimes(); } 
    });

    myStatusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    myStatusBarItem.command = 'simple-pomodoro.menu';
    stopTimer(); // Estado inicial
    myStatusBarItem.show();

    context.subscriptions.push(menuCommand, myStatusBarItem);
}

// --- LÓGICA DEL TEMPORIZADOR ---
function startTimer(mode: 'TRABAJO' | 'DESCANSO') {
    const config = vscode.workspace.getConfiguration('simple-pomodoro');
    const minutes = mode === 'TRABAJO' 
        ? config.get<number>('workTime') || 25 
        : config.get<number>('breakTime') || 5;

    if (interval) { clearInterval(interval); }
    
    currentMode = mode;
    isPaused = false;
    secondsLeft = minutes * 60;
    totalSeconds = secondsLeft;
    
    updateStatusBar();

    interval = setInterval(() => {
        if (!isPaused) {
            secondsLeft--;
            updateStatusBar();

            if (secondsLeft <= 0) {
                handleTimerFinished();
            }
        }
    }, 1000);
}

function handleTimerFinished() {
    const completedMode = currentMode;
    stopTimer();
    
    const nextMode = completedMode === 'TRABAJO' ? 'DESCANSO' : 'TRABAJO';
    
    if (completedMode !== 'PARADO') {
        showBeautifulNotification(completedMode, () => {
            startTimer(nextMode);
        });
    }
}

function stopTimer() {
    if (interval) { clearInterval(interval); interval = undefined; }
    currentMode = 'PARADO';
    isPaused = false;
    myStatusBarItem.text = "$(play) Pomodoro";
    myStatusBarItem.color = undefined;
    myStatusBarItem.tooltip = "Click para iniciar";
}

function togglePause() {
    if (currentMode === 'PARADO') return;
    isPaused = !isPaused;
    updateStatusBar();
}

function updateStatusBar() {
    const m = Math.floor(secondsLeft / 60);
    const s = secondsLeft % 60;
    const timeString = `${m}:${s.toString().padStart(2, '0')}`;

    if (currentMode === 'PARADO') return;

    if (isPaused) {
        myStatusBarItem.text = `$(debug-pause) ${timeString} (Pausado)`;
        myStatusBarItem.color = '#FFA500';
    } else {
        const progress = totalSeconds > 0 ? secondsLeft / totalSeconds : 0;
        const moons = ['🌑', '🌘', '🌗', '🌖', '🌕'];
        const moonIndex = Math.ceil(progress * (moons.length - 1));
        const moonIcon = moons[moonIndex] || '🌑';

        const label = currentMode === 'TRABAJO' ? currentTaskName : 'Break';
        myStatusBarItem.text = `${moonIcon} ${timeString} [${label}]`;
        myStatusBarItem.color = currentMode === 'TRABAJO' ? '#FF5555' : '#55FF55';
    }
}

// --- VENTANA BONITA (WEBVIEW) ---
function showBeautifulNotification(completedMode: 'TRABAJO' | 'DESCANSO', callback: () => void) {
    const panel = vscode.window.createWebviewPanel(
        'pomodoroNotification',
        completedMode === 'TRABAJO' ? '¡Tiempo de Descanso!' : '¡A Trabajar!',
        vscode.ViewColumn.Two,
        { enableScripts: true }
    );

    const config = vscode.workspace.getConfiguration('simple-pomodoro');
    const workTime = config.get<number>('workTime') || 25;
    const breakTime = config.get<number>('breakTime') || 5;
    const isWorkFinished = completedMode === 'TRABAJO';
    
    const title = isWorkFinished ? '☕ HORA DEL BREAK' : '🚀 LET\'S CODE';
    const message = isWorkFinished 
        ? '¡Gran trabajo! Tu cerebro necesita recargar dopamina. Levántate y estira.' 
        : 'Descanso terminado. Es hora de construir cosas increíbles.';
    const btnText = isWorkFinished 
        ? `Comenzar ${breakTime} min de Descanso` 
        : `Comenzar ${workTime} min de Focus`;
    const bgGradient = isWorkFinished 
        ? 'linear-gradient(135deg, #11998e 0%, #38ef7d 100%)' 
        : 'linear-gradient(135deg, #FF416C 0%, #FF4B2B 100%)';

    panel.webview.html = `
        <!DOCTYPE html>
        <html lang="es">
        <head>
            <meta charset="UTF-8">
            <style>
                body { margin: 0; height: 100vh; display: flex; justify-content: center; align-items: center; background: #1a1a1a; font-family: sans-serif; overflow: hidden; }
                .card { background: rgba(255, 255, 255, 0.05); backdrop-filter: blur(10px); padding: 40px; border-radius: 20px; text-align: center; width: 80%; max-width: 500px; box-shadow: 0 20px 50px rgba(0,0,0,0.5); animation: float 6s ease-in-out infinite; }
                h1 { font-size: 3rem; margin: 0 0 10px 0; background: ${bgGradient}; -webkit-background-clip: text; -webkit-text-fill-color: transparent; font-weight: 800; }
                p { font-size: 1.2rem; color: #cccccc; margin-bottom: 40px; }
                button { background: ${bgGradient}; border: none; padding: 18px 36px; color: white; font-size: 1.1rem; font-weight: bold; border-radius: 50px; cursor: pointer; transition: transform 0.2s; }
                button:hover { transform: scale(1.05); }
                @keyframes float { 0% { transform: translateY(0px); } 50% { transform: translateY(-10px); } 100% { transform: translateY(0px); } }
            </style>
        </head>
        <body>
            <audio autoplay><source src="https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3" type="audio/mpeg"></audio>
            <div class="card">
                <h1>${title}</h1>
                <p>${message}</p>
                <button onclick="startNext()">${btnText}</button>
            </div>
            <script>
                const vscode = acquireVsCodeApi();
                function startNext() { vscode.postMessage({ command: 'start' }); }
            </script>
        </body>
        </html>
    `;

    panel.webview.onDidReceiveMessage(message => {
        if (message.command === 'start') {
            panel.dispose();
            callback();
        }
    });
}

// --- FUNCIÓN DE CONFIGURACIÓN RÁPIDA ---
async function configureTimes() {
    const config = vscode.workspace.getConfiguration('simple-pomodoro');
    const currentWork = config.get<number>('workTime');
    const currentBreak = config.get<number>('breakTime');

    // Input para TRABAJO
    const newWork = await vscode.window.showInputBox({
        title: 'Configuración de Trabajo',
        prompt: 'Minutos de trabajo:',
        value: currentWork?.toString(),
        validateInput: (value) => isNaN(Number(value)) ? 'Escribe un número' : null
    });
    if (!newWork) return;

    // Input para DESCANSO
    const newBreak = await vscode.window.showInputBox({
        title: 'Configuración de Descanso',
        prompt: 'Minutos de descanso:',
        value: currentBreak?.toString(),
        validateInput: (value) => isNaN(Number(value)) ? 'Escribe un número' : null
    });
    if (!newBreak) return;

    await config.update('workTime', Number(newWork), true);
    await config.update('breakTime', Number(newBreak), true);
    vscode.window.showInformationMessage(`Guardado: ${newWork}min / ${newBreak}min`);
}

export function deactivate() {
    stopTimer();
}