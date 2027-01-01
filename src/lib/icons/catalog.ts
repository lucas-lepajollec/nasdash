/**
 * The icons offered for pages, categories, machines and actions. Each is one
 * thing said twice: a drawn icon (a Lucide name) and an emoji, so that what was
 * chosen still means the same when the style of the icons changes. The words
 * are those the emoji does not know (`words.<language>.json` has its own), in
 * the five languages at once: they are only searched, never shown.
 */
export type IconEntry = readonly [lucide: string, emoji: string, words?: string];
export const ICON_GROUPS: readonly { id: string; icons: readonly IconEntry[] }[] = [
  { id: 'servers', icons: [
    ['Server', '🗄️', 'serveur server servidor nas rack homelab'], ['ServerCog', '⚙️', 'serveur server servidor proxmox hyperviseur'], ['Cpu', '⚡', 'processeur processor procesador prozessor processore'], ['MemoryStick', '📼', 'mémoire ram memory memoria speicher'], ['HardDrive', '💽', 'disque disk disco festplatte stockage storage nas'],
    ['Database', '🛢️', 'base de données database datenbank sql postgres'], ['Container', '🐳', 'docker conteneur contenedor contenitore podman'], ['Boxes', '📦', 'docker pile stack conteneurs services'], ['Monitor', '🖥️', 'écran ordinateur desktop bildschirm schermo'], ['Laptop', '💻'],
    ['Smartphone', '📱', 'mobile téléphone'], ['Tablet', '📲', 'tablette'], ['Printer', '🖨️'], ['Keyboard', '⌨️'], ['Mouse', '🖱️'], ['Bot', '🤖', 'ia ai agent assistant ki'], ['BrainCircuit', '🧠', 'ia ai ki modèle llm'], ['Terminal', '👨‍💻', 'console shell ssh'], ['CodeXml', '🧑‍💻', 'code dev développement programmation'], ['GitBranch', '🐙', 'git forge dépôt repository'], ['CircuitBoard', '📠', 'carte électronique raspberry arduino'], ['BatteryCharging', '🔋', 'onduleur ups batterie usv'], ['Plug', '🔌', 'prise électricité'],
  ] },
  { id: 'network', icons: [
    ['Network', '🕸️', 'réseau red netzwerk rete lan'], ['Router', '🛰️', 'routeur box internet'], ['Wifi', '📶', 'wlan sans fil'], ['Globe', '🌐', 'web internet domaine site'], ['Earth', '🌍', 'internet monde'], ['Cloud', '☁️', 'nuage nube wolke'], ['CloudUpload', '🌩️', 'envoi sauvegarde upload'], ['CloudDownload', '📡', 'téléchargement download'], ['RadioTower', '📻', 'antenne'], ['Link', '🔗', 'lien adresse'],
    ['Waypoints', '🧭', 'vpn proxy tunnel maillage'], ['Shield', '🛡️', 'sécurité pare-feu firewall seguridad sicherheit'], ['ShieldCheck', '✅', 'protégé sécurité vpn'], ['Lock', '🔒', 'verrou'], ['KeyRound', '🔑', 'clé mot de passe'], ['Fingerprint', '🪪', 'identité empreinte connexion'], ['Ban', '⛔', 'bloquer dns pub adblock'], ['Gauge', '⏱️', 'débit vitesse speedtest'], ['Activity', '💓', 'surveillance monitoring état'], ['Share2', '🔀', 'partage'],
  ] },
  { id: 'files', icons: [
    ['Folder', '📁'], ['FolderOpen', '📂'], ['File', '📄'], ['FileText', '📝'], ['Files', '🗂️'], ['Archive', '🗃️', 'sauvegarde backup archives'], ['DatabaseBackup', '💾', 'sauvegarde backup copia sicherung'], ['FolderSync', '🔄', 'synchronisation syncthing nextcloud'], ['Download', '⬇️', 'téléchargement torrent'], ['Upload', '⬆️', 'envoi'], ['Trash2', '🗑️'], ['Clipboard', '📋'], ['Notebook', '📓', 'carnet notes'], ['BookOpen', '📖', 'livre lecture bd manga'], ['Library', '📚', 'bibliothèque livres ebooks'], ['Newspaper', '📰', 'actualités rss flux'], ['Bookmark', '🔖', 'favori'], ['Tag', '🏷️'], ['Paperclip', '📎'], ['ChartColumn', '📊', 'graphique statistiques'], ['ChartLine', '📈', 'graphique bourse'], ['ChartPie', '📉', 'graphique part'], ['Table', '🧮', 'tableur tableau'],
  ] },
  { id: 'media', icons: [
    ['Clapperboard', '🎬', 'film jellyfin plex emby'], ['Popcorn', '🍿', 'cinéma soirée'], ['Tv', '📺', 'série télé'], ['Film', '🎞️', 'film vidéo'], ['Video', '📹', 'caméra surveillance'], ['Cctv', '🎥', 'caméra surveillance'], ['Camera', '📷', 'photo'], ['Images', '🖼️', 'photos immich galerie'], ['Music', '🎵', 'musique navidrome'], ['Headphones', '🎧', 'écoute audio podcast'], ['Disc3', '💿', 'album vinyle'], ['Mic', '🎤', 'micro voix'], ['Podcast', '🎙️'], ['Radio', '📟', 'radio'], ['Volume2', '🔊', 'son'], ['Guitar', '🎸'], ['Piano', '🎹'], ['Drum', '🥁'], ['Palette', '🎨', 'thème couleurs'], ['Brush', '🖌️', 'dessin'],
  ] },
  { id: 'home', icons: [
    ['House', '🏠', 'accueil domicile home'], ['HousePlug', '🏡', 'domotique home assistant smart'], ['Building2', '🏢', 'bureau entreprise'], ['Lightbulb', '💡', 'lampe lumière'], ['Lamp', '🛋️', 'salon lampe'], ['Bed', '🛏️', 'chambre'], ['Bath', '🛁', 'salle de bain'], ['CookingPot', '🍳', 'cuisine'], ['WashingMachine', '🧺', 'lave-linge lessive'], ['Thermometer', '🌡️', 'température'], ['Droplet', '💧', 'eau'], ['Flame', '🔥', 'chauffage feu'], ['Fan', '🌀', 'ventilateur clim'], ['DoorOpen', '🚪', 'porte'], ['Sprout', '🌱', 'jardin plante'], ['ShoppingCart', '🛒', 'courses'], ['Wallet', '👛', 'argent budget'], ['CreditCard', '💳', 'banque'], ['Euro', '💶', 'argent budget'], ['Gift', '🎁'],
  ] },
  { id: 'people', icons: [
    ['User', '👤', 'personne compte'], ['Users', '👥', 'famille équipe'], ['Baby', '👶', 'enfant'], ['Heart', '❤️', 'santé favori'], ['Smile', '😀'], ['MessageCircle', '💬', 'discussion chat'], ['MessageSquareText', '🗨️', 'message note'], ['Mail', '✉️', 'courrier email'], ['Inbox', '📥', 'boîte réception'], ['Send', '📤', 'envoyer telegram'], ['Phone', '📞', 'téléphone'], ['Bell', '🔔', 'notification alerte'], ['Calendar', '📅', 'agenda'], ['Clock', '🕒', 'heure'], ['AlarmClock', '⏰', 'réveil'], ['GraduationCap', '🎓', 'école études'], ['Briefcase', '💼', 'travail'], ['Languages', '🈯', 'langue traduction'], ['Accessibility', '♿'], ['HeartPulse', '🩺', 'santé'],
  ] },
  { id: 'tools', icons: [
    ['Settings', '🔩', 'réglages paramètres ajustes einstellungen'], ['SlidersHorizontal', '🎛️', 'réglages'], ['Wrench', '🔧', 'outil'], ['Hammer', '🔨', 'outil'], ['ToolCase', '🧰', 'outils'], ['FlaskConical', '🧪', 'test labo essai'], ['Microscope', '🔬'], ['Telescope', '🔭', 'astronomie'], ['Search', '🔍', 'recherche'], ['Bug', '🐛', 'bogue erreur'], ['Puzzle', '🧩', 'extension module'], ['LayoutDashboard', '🪟', 'tableau de bord page widgets'], ['LayoutGrid', '🔲', 'grille'], ['List', '📃', 'liste'], ['SquareCheck', '☑️', 'tâches todo'], ['Target', '🎯', 'objectif'], ['Pin', '📌'], ['MapPin', '📍', 'lieu'], ['Map', '🗺️', 'carte'], ['Scale', '⚖️', 'droit'], ['Ruler', '📏', 'mesure'], ['Scissors', '✂️'], ['Pencil', '✏️', 'écrire'], ['Calculator', '🧾', 'calcul'], ['QrCode', '🔳', 'code'],
  ] },
  { id: 'signs', icons: [
    ['Star', '⭐', 'favori'], ['Sparkles', '✨', 'nouveau ia'], ['Zap', '🌟', 'éclair rapide'], ['Rocket', '🚀', 'lancement'], ['Crown', '👑'], ['Trophy', '🏆'], ['Medal', '🎖️'], ['Flag', '🚩', 'drapeau'], ['Check', '✔️', 'fait'], ['X', '❌', 'fermer'], ['Plus', '➕', 'ajouter'], ['CircleAlert', '❗', 'attention'], ['TriangleAlert', '⚠️', 'attention danger'], ['Info', 'ℹ️'], ['CircleQuestionMark', '❓', 'aide'], ['Construction', '🚧', 'travaux'], ['Power', '🔘', 'marche arrêt'], ['Play', '▶️', 'lecture'], ['Hourglass', '⏳', 'attente'], ['Eye', '👁️', 'voir'], ['EyeOff', '🙈', 'caché secret'], ['Ghost', '👻', 'caché'], ['Skull', '💀'], ['Anchor', '⚓'],
  ] },
  { id: 'nature', icons: [
    ['Sun', '☀️', 'jour météo'], ['Moon', '🌙', 'nuit'], ['CloudSun', '⛅', 'météo'], ['CloudRain', '🌧️', 'pluie météo'], ['Snowflake', '❄️', 'froid'], ['Waves', '🌊', 'mer océan'], ['Mountain', '⛰️', 'montagne'], ['TreePine', '🌲', 'forêt arbre'], ['Flower2', '🌸', 'fleur'], ['Leaf', '🍃', 'écologie'], ['Cat', '🐱'], ['Dog', '🐶'], ['Bird', '🐦'], ['Fish', '🐟'], ['Rabbit', '🐰'], ['Turtle', '🐢'], ['Squirrel', '🐿️'], ['Snail', '🐌'], ['PawPrint', '🐾', 'animal'], ['Coffee', '☕', 'café pause'], ['Pizza', '🍕'], ['UtensilsCrossed', '🍽️', 'repas recettes'], ['Wine', '🍷', 'vin cave'], ['Beer', '🍺'], ['Apple', '🍎'], ['CakeSlice', '🍰', 'anniversaire'],
  ] },
  { id: 'travel', icons: [
    ['Car', '🚗', 'voiture'], ['Truck', '🚚', 'livraison'], ['Bus', '🚌'], ['TrainFront', '🚆', 'train'], ['Bike', '🚲', 'vélo'], ['Plane', '✈️', 'avion voyage'], ['Ship', '🚢', 'bateau'], ['Sailboat', '⛵', 'bateau voile'], ['Fuel', '⛽', 'essence'], ['Luggage', '🧳', 'valise vacances'], ['Tent', '⛺', 'camping'], ['TreePalm', '🏝️', 'vacances plage'], ['Castle', '🏰', 'château'], ['Factory', '🏭', 'usine'], ['Landmark', '🏛️', 'musée administration'], ['Store', '🏪', 'boutique magasin'],
  ] },
  { id: 'play', icons: [
    ['Gamepad2', '🎮', 'jeu jeux console steam'], ['Joystick', '🕹️', 'jeu rétro arcade romm'], ['Dices', '🎲', 'jeu de société'], ['Pickaxe', '⛏️', 'minecraft'], ['Swords', '⚔️', 'jeu rôle'], ['Spade', '♠️', 'cartes'], ['Volleyball', '🏐', 'sport ballon'], ['Dumbbell', '🏋️', 'sport musculation'], ['PartyPopper', '🎉', 'fête'], ['Ticket', '🎫', 'billet'], ['Theater', '🎭', 'spectacle'], ['WandSparkles', '🪄', 'magie'], ['FerrisWheel', '🎡', 'parc manège'], ['Footprints', '👣', 'marche'],
  ] },
];
/** Emojis that have no drawn icon of their own; they keep the nearest one when the style changes. */
export const MORE_EMOJIS: readonly { id: string; icon: string; emojis: readonly string[] }[] = [
  { id: 'nature', icon: 'PawPrint', emojis: ['🐭', '🐹', '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐮', '🐷', '🐸', '🐵', '🐔', '🐧', '🦆', '🦅', '🦉', '🐺', '🐴', '🦄', '🐝', '🦋', '🐞', '🐍', '🐘', '🦖', '🦀', '🦑', '🐬', '🦈'] },
  { id: 'nature', icon: 'UtensilsCrossed', emojis: ['🍔', '🍟', '🌮', '🍜', '🍣', '🍩', '🍪', '🍫', '🍦', '🍓', '🍋', '🍉', '🥑', '🥕', '🍄', '🧀', '🍵', '🍻', '🥂'] },
  { id: 'travel', icon: 'Car', emojis: ['🏎️', '🚓', '🚑', '🚒', '🚜', '🏍️', '🛴', '🚁'] },
  { id: 'play', icon: 'Trophy', emojis: ['⚽', '🏀', '🏈', '🎾', '🎱', '🎳', '🛹', '🎿', '🏄'] },
];
