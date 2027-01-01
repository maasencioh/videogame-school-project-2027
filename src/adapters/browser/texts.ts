// Every text that players can see, in every language. The compiler complains when a translation is missing.
import type { ControllerModel } from "./switch2Protocol.ts";

export type Language = "fr" | "en" | "es";

export interface Texts {
  title: string;
  /** For screen readers. */
  game: string;
  languages: string;

  // Start screen
  connect: string;
  story: string;
  solo: string;
  coop: string;
  move: string;
  jump: string;
  gather: string;
  punch: string;
  superPower: string;
  player1: string;
  player2: string;
  rightJoyCon: string;
  leftJoyCon: string;
  player1Move: string;
  player2Move: string;
  stick: string;
  firstKey: string;
  secondKey: string;
  thirdKey: string;
  fruitHint: string;
  friendHint: string;
  lastHint: string;

  // In the game. Short: these must fit in their panels.
  level: (levelNumber: number) => string;
  superReady: string;
  out: string;
  needsFruit: string;
  hunter: string;
  turtleBoss: string;
  oldDragon: string;
  won: string;
  nextLevel: (levelNumber: number) => string;
  gameWon: string;
  gameWonStory: string;
  playAgain: string;
  gameOver: string;
  tryAgain: string;
  paused: string;
  continueGame: string;
  restartLevel: string;
  toStartScreen: string;
  menuController: string;
  menuKeyboard: string;

  // Controllers
  models: Record<ControllerModel, string>;
  connecting: string;
  connected: (player: number, model: string) => string;
  disconnected: (player: number) => string;
  nothingPicked: string;
  noBluetooth: string;
  tooManyControllers: string;
  alreadyConnected: string;
  stillConnecting: string;
  listDidNotOpen: string;
  wrongDevice: string;
  couldNotConnect: string;
}

// \u202f is the thin space that French puts before ! ? and :. It also keeps the sign on the same line.
export const TEXTS: Record<Language, Texts> = {
  fr: {
    title: "Notre jeu de plateforme",
    game: "Le jeu",
    languages: "Langue",

    connect: "Connecter une manette",
    story:
      "Un trou noir s’est ouvert au-dessus de la forêt. Le chef des tortues en est sorti dans son vaisseau, avec le chasseur accroché dessous. Ils ont coupé tous les arbres pour voler les fruits\u202f! Lapin et Gorille font équipe pour les récupérer.",
    solo: "1 joueur",
    coop: "2 joueurs",
    move: "Bouger",
    jump: "Sauter",
    gather: "Ramasser",
    punch: "Frapper",
    superPower: "Super pouvoir",
    player1: "Joueur 1 (Lapin)",
    player2: "Joueur 2 (Gorille)",
    rightJoyCon: "Joy-Con droit, Pro Controller",
    leftJoyCon: "Joy-Con gauche",
    player1Move: "A et D",
    player2Move: "← et →",
    stick: "Joystick",
    firstKey: "1re touche après M",
    secondKey: "2e touche après M",
    thirdKey: "3e touche après M",
    fruitHint: "Ramasse des fruits pour regagner des vies. Si tu as tes 5 vies, 5 fruits chargent ton super pouvoir.",
    friendHint: "Ton ami est K.O.\u202f? Ramasse un fruit et il revient\u202f!",
    lastHint: "Tiens le Joy-Con à l’horizontale. Joystick pour choisir, A, + ou − pour commencer. Menu de pause\u202f: Entrée, + ou −. Bats le chasseur, puis le chef des tortues\u202f!",

    level: (levelNumber) => `Niveau ${levelNumber}`,
    superReady: "SUPER\u202f!",
    out: "K.O.",
    needsFruit: "il faut un fruit",
    hunter: "Le chasseur",
    turtleBoss: "Le chef des tortues",
    oldDragon: "Le vieux dragon",
    won: "Bravo\u202f!",
    nextLevel: (levelNumber) => `Prépare-toi\u202f: le niveau ${levelNumber} arrive\u202f!`,
    gameWon: "Victoire\u202f!",
    gameWonStory: "Les trois méchants sont battus et la forêt retrouve ses fruits.",
    playAgain: "Appuie sur Entrée, + ou − pour rejouer",
    gameOver: "Fin de la partie",
    tryAgain: "Appuie sur Entrée, + ou − pour réessayer",
    paused: "Pause",
    continueGame: "Continuer",
    restartLevel: "Recommencer le niveau",
    toStartScreen: "Retour à l’écran de départ",
    menuController: "Manette\u202f: joystick ↑ ↓ pour choisir, A, + ou − pour valider",
    menuKeyboard: "Clavier\u202f: ↑ ↓ ou W S pour choisir, Entrée pour valider",

    models: { "joycon-left": "Joy-Con 2 gauche", "joycon-right": "Joy-Con 2 droit", pro: "Pro Controller 2" },
    connecting:
      "Garde le bouton de synchro appuyé jusqu’à ce que les lumières clignotent, puis choisis la manette dans la liste. Ça ne marche pas\u202f? Appuie encore sur ce bouton.",
    connected: (player, model) => `Joueur ${player}\u202f: ${model} connecté.`,
    disconnected: (player) =>
      `Joueur ${player}\u202f: manette déconnectée. Clique sur «\u202fConnecter une manette\u202f» pour la reconnecter.`,
    nothingPicked:
      "Tu n’as pas choisi de manette. Si la liste était vide, garde le bouton de synchro appuyé pendant qu’elle est ouverte, et vérifie que le Bluetooth est allumé.",
    noBluetooth: "Ce navigateur ne peut pas connecter de manette. Ouvre le jeu dans Chrome sur un ordinateur.",
    tooManyControllers: "Il y a déjà 2 manettes connectées. Éteins-en une avant d’en connecter une autre.",
    alreadyConnected: "Cette manette est déjà connectée.",
    stillConnecting:
      "La manette est en train de se connecter. Garde encore son bouton de synchro appuyé jusqu’à ce que les lumières clignotent.",
    listDidNotOpen:
      "Le navigateur n’a pas pu ouvrir la liste Bluetooth. Vérifie que le Bluetooth est allumé et réessaie.",
    wrongDevice: "Ce n’est pas une manette de Switch 2. Choisis un Joy-Con 2 ou un Pro Controller 2.",
    couldNotConnect:
      "La manette n’a pas pu se connecter. Garde son bouton de synchro appuyé jusqu’à ce que les lumières clignotent, puis réessaie.",
  },

  en: {
    title: "Our Platform Game",
    game: "The game",
    languages: "Language",

    connect: "Connect controller",
    story:
      "A black hole opened over the forest. Out came the turtle boss in his ship, with the hunter hanging from it. They cut down all the trees to steal the fruit! Rabbit and Gorilla team up to get it back.",
    solo: "1 player",
    coop: "2 players",
    move: "Move",
    jump: "Jump",
    gather: "Gather",
    punch: "Punch",
    superPower: "Super power",
    player1: "Player 1 (Rabbit)",
    player2: "Player 2 (Gorilla)",
    rightJoyCon: "Right Joy-Con, Pro Controller",
    leftJoyCon: "Left Joy-Con",
    player1Move: "A and D",
    player2Move: "← and →",
    stick: "Stick",
    firstKey: "1st key right of M",
    secondKey: "2nd key right of M",
    thirdKey: "3rd key right of M",
    fruitHint: "Gather fruit to get lives back. With all 5 lives, 5 fruits charge your super power.",
    friendHint: "Is your friend out? One fruit brings them back!",
    lastHint: "Hold a Joy-Con sideways. Stick to choose, A, + or − to start. Pause menu: Enter, + or −. Beat the hunter, and then the turtle boss!",

    level: (levelNumber) => `Level ${levelNumber}`,
    superReady: "SUPER!",
    out: "OUT",
    needsFruit: "needs a fruit",
    hunter: "The hunter",
    turtleBoss: "The turtle boss",
    oldDragon: "The old dragon",
    won: "You did it!",
    nextLevel: (levelNumber) => `Get ready: level ${levelNumber} is coming!`,
    gameWon: "Victory!",
    gameWonStory: "All three bosses are beaten and the forest has its fruit back.",
    playAgain: "Press Enter, + or − to play again",
    gameOver: "Game over",
    tryAgain: "Press Enter, + or − to try again",
    paused: "Paused",
    continueGame: "Continue",
    restartLevel: "Restart the level",
    toStartScreen: "Back to the start screen",
    menuController: "Controller: stick ↑ ↓ to choose, A, + or − to confirm",
    menuKeyboard: "Keyboard: ↑ ↓ or W S to choose, Enter to confirm",

    models: { "joycon-left": "left Joy-Con 2", "joycon-right": "right Joy-Con 2", pro: "Pro Controller 2" },
    connecting:
      "Hold the sync button until the lights flash, and pick the controller in the list. Still waiting after that? Hold sync again.",
    connected: (player, model) => `Player ${player}: ${model} connected.`,
    disconnected: (player) =>
      `Player ${player}: controller disconnected. Click "Connect controller" to connect it again.`,
    nothingPicked:
      "No controller picked. If the list was empty, hold the sync button while the list is open, and check that Bluetooth is on.",
    noBluetooth: "This browser cannot connect controllers. Open the game in Chrome on a computer.",
    tooManyControllers: "Two controllers are already connected. Turn one off before you connect another.",
    alreadyConnected: "That controller is already connected.",
    stillConnecting: "The controller is still connecting. Hold its sync button again until the lights flash.",
    listDidNotOpen: "The browser could not open the Bluetooth list. Check that Bluetooth is on and try again.",
    wrongDevice: "That is not a Switch 2 controller. Pick a Joy-Con 2 or a Pro Controller 2.",
    couldNotConnect:
      "Could not connect to the controller. Hold its sync button until the lights flash and try again.",
  },

  es: {
    title: "Nuestro juego de plataformas",
    game: "El juego",
    languages: "Idioma",

    connect: "Conectar un mando",
    story:
      "Un agujero negro se abrió sobre el bosque. De él salió el jefe tortuga en su nave, con el cazador colgando de ella. ¡Cortaron todos los árboles para robar la fruta! Conejo y Gorila forman equipo para recuperarla.",
    solo: "1 jugador",
    coop: "2 jugadores",
    move: "Moverse",
    jump: "Saltar",
    gather: "Recoger",
    punch: "Golpear",
    superPower: "Superpoder",
    player1: "Jugador 1 (Conejo)",
    player2: "Jugador 2 (Gorila)",
    rightJoyCon: "Joy-Con derecho, Pro Controller",
    leftJoyCon: "Joy-Con izquierdo",
    player1Move: "A y D",
    player2Move: "← y →",
    stick: "Palanca",
    firstKey: "1.ª tecla tras la M",
    secondKey: "2.ª tecla tras la M",
    thirdKey: "3.ª tecla tras la M",
    fruitHint: "Recoge fruta para recuperar vidas. Si tienes tus 5 vidas, 5 frutas cargan tu superpoder.",
    friendHint: "¿Tu amigo está fuera? ¡Recoge una fruta y volverá!",
    lastHint: "Sujeta el Joy-Con en horizontal. Palanca para elegir, A, + o − para empezar. Menú de pausa: Intro, + o −. ¡Vence al cazador y después al jefe tortuga!",

    level: (levelNumber) => `Nivel ${levelNumber}`,
    superReady: "¡SÚPER!",
    out: "FUERA",
    needsFruit: "necesita fruta",
    hunter: "El cazador",
    turtleBoss: "El jefe tortuga",
    oldDragon: "El viejo dragón",
    won: "¡Muy bien!",
    nextLevel: (levelNumber) => `¡Prepárate: llega el nivel ${levelNumber}!`,
    gameWon: "¡Victoria!",
    gameWonStory: "Los tres jefes están vencidos y el bosque ha recuperado su fruta.",
    playAgain: "Pulsa Intro, + o − para jugar otra vez",
    gameOver: "Fin de la partida",
    tryAgain: "Pulsa Intro, + o − para volver a intentarlo",
    paused: "Pausa",
    continueGame: "Continuar",
    restartLevel: "Empezar el nivel otra vez",
    toStartScreen: "Volver a la pantalla de inicio",
    menuController: "Mando: palanca ↑ ↓ para elegir, A, + o − para confirmar",
    menuKeyboard: "Teclado: ↑ ↓ o W S para elegir, Intro para confirmar",

    models: { "joycon-left": "Joy-Con 2 izquierdo", "joycon-right": "Joy-Con 2 derecho", pro: "Pro Controller 2" },
    connecting:
      "Mantén pulsado el botón de sincronización hasta que parpadeen las luces y elige el mando en la lista. ¿Sigue sin conectarse? Vuelve a pulsar ese botón.",
    connected: (player, model) => `Jugador ${player}: ${model} conectado.`,
    disconnected: (player) =>
      `Jugador ${player}: mando desconectado. Haz clic en «Conectar un mando» para volver a conectarlo.`,
    nothingPicked:
      "No has elegido ningún mando. Si la lista estaba vacía, mantén pulsado el botón de sincronización mientras está abierta y comprueba que el Bluetooth está encendido.",
    noBluetooth: "Este navegador no puede conectar mandos. Abre el juego en Chrome en un ordenador.",
    tooManyControllers: "Ya hay 2 mandos conectados. Apaga uno antes de conectar otro.",
    alreadyConnected: "Ese mando ya está conectado.",
    stillConnecting:
      "El mando todavía se está conectando. Mantén pulsado otra vez su botón de sincronización hasta que parpadeen las luces.",
    listDidNotOpen:
      "El navegador no ha podido abrir la lista de Bluetooth. Comprueba que el Bluetooth está encendido e inténtalo otra vez.",
    wrongDevice: "Ese no es un mando de Switch 2. Elige un Joy-Con 2 o un Pro Controller 2.",
    couldNotConnect:
      "No se ha podido conectar el mando. Mantén pulsado su botón de sincronización hasta que parpadeen las luces e inténtalo otra vez.",
  },
};
