// Kakak's fourth field selects a take on the phone reel. Kai's replies use
// the matching CHAT index on the close-mic reels.
export const sister = 'Sister'
const kai = 'Kai'
export const CHAT = [
  [0,sister,"Kai… are you home already? Why’s your bedroom light on?","Kai… udah pulang, ya? Kok lampu kamarmu nyala?"],
  [0,kai,"We just left Palmerah, Sis. I caught the last train."],
  [1,sister,"It’s your desk lamp, Kai… I can see the light under the door.","Lampu meja kamu, Kai. Tuh, keliatan dari bawah pintu."],
  [1,kai,"I took that lamp to work last week."],
  [3,sister,"Wait… why can I hear a train in your room?","Eh, bentar deh… kok ada suara kereta di kamarmu?"],
  [4,kai,"Can you check my old work laptop? I left it in my room."],
  [5,sister,"Shh, Kai… listen for a second, okay?","Ssst… diem dulu, Kai. Coba dengerin, ya."],
  [5,kai,"I heard someone typing. It stopped the second I picked an answer."],
  [5,kai,"I’m not moving. I can still hear footsteps."],
  [5,sister,"Did you leave your alarm on? It’s been ringing this whole time.","Alarm kamu belom dimatiin, ya? Dari tadi bunyi terus."],
  [6,kai,"That alarm only goes off at six in the morning."],
  [6,sister,"Kai… it stopped. Your chair just moved.","Kai… udah berhenti. Kursi kamu barusan geser."],
  [7,kai,"I can see Sudimara. Don’t open my bedroom door yet."]
]
export const WAKE = "Kai… bangun, yuk. Udah pagi."

// Seconds after the trailing foot settles on the platform. Each recording
// starts once. The shorter subtitle changes follow the pauses in that take.
export const platformCall = [
  [.68, 'Kai', 'Loh… tiba-tiba di Sudimara?', 'Wait… how’d I end up at Sudimara?', 'kaiHome'],
  [3.55, 'Kai', 'Udah sampe, Kak. Ini baru sampe di Sudimara.', 'I’m here, Sis. I just got to Sudimara.', 'kaiCall'],
  [6.12, 'Kai', 'Barusan gue abis ngalamin kejadian yang bener-bener aneh.', 'Something really weird just happened to me.'],
  [10.16, 'Kakak', 'Ketiduran kali lo?', 'Maybe you dozed off?', 'sisterHome'],
  [12.29, 'Kakak', 'Udah, buruan pulang. Dah malem.', 'Come on, hurry home. It’s late.']
]
