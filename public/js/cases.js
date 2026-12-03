// Sussmates case deck. The data is plain JSON (DATA below): six on-camera actions, three prompt packs, and for each
// pack and action a list of cases, each a real prompt for the detectives and a decoy for the Mole: the same gesture,
// a different question, so the Mole always has something plausible to react to.
//
// Schema:
//   ACTIONS: [{ id, name, cue, help }]          id is one of raise_hand, count_fingers, thumbs_vote, cover_left_eye,
//                                               cover_left_ear, cover_mouth; cue is the big instruction on the HUD
//   PACKS:   [{ id, name, blurb }]
//   CASES:   { [packId]: { [actionId]: [{ prompt, decoy }] } }
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SussmatesCases = factory();
})(typeof self !== 'undefined' ? self : this, () => {
  const DATA = {
    "ACTIONS": [
      { "id": "raise_hand", "name": "Raise a hand", "cue": "Raise your hand if...", "help": "Hand up high and keep it there, or keep both hands down." },
      { "id": "count_fingers", "name": "Count on your fingers", "cue": "Show with your fingers...", "help": "Hold your answer up to the camera. Five means five or more. A fist is zero." },
      { "id": "thumbs_vote", "name": "Thumbs up, down or sideways", "cue": "Thumbs up, down or sideways", "help": "Thumbs up if you agree, down if you don't, sideways if you can't decide." },
      { "id": "cover_left_eye", "name": "Cover your left eye", "cue": "Cover your LEFT eye if...", "help": "Your left: it's on the left of your own picture (your camera is a mirror). If not, keep both eyes open." },
      { "id": "cover_left_ear", "name": "Cover your left ear", "cue": "Cover your LEFT ear if...", "help": "Your left: it's on the left of your own picture (your camera is a mirror). If not, hands down." },
      { "id": "cover_mouth", "name": "Cover your mouth", "cue": "Cover your mouth if...", "help": "No comment: hand over your mouth if it's true. If not, keep that poker face." }
    ],
    "PACKS": [
      { "id": "office", "name": "After-Hours Office Noir", "blurb": "Meetings, inboxes and the things we do on mute." },
      { "id": "alibis", "name": "Classic Alibis & Icebreakers", "blurb": "Easy-going confessions for any crowd." },
      { "id": "unhinged", "name": "Hardboiled & Unhinged", "blurb": "Spicier habits, sharper takes. Still safe for work." }
    ],
    "CASES": {
      "office": {
        "raise_hand": [
          { "prompt": "you've ever muted yourself just to laugh at someone", "decoy": "you've ever taken a call from the bathroom" },
          { "prompt": "you're wearing pyjama pants below the desk right now", "decoy": "you've got a cup of tea or coffee within reach right now" },
          { "prompt": "you've ever pretended your internet dropped to leave a call", "decoy": "you've ever joined a call from your car" },
          { "prompt": "you've ever replied 'sounds good' without reading the message", "decoy": "you've ever sent a message to the wrong group chat" },
          { "prompt": "you have more than 20 browser tabs open right now", "decoy": "you have a sticky note on your screen right now" },
          { "prompt": "you've ever scheduled an email so it looks like you worked late", "decoy": "you've ever worked from bed for a whole day" },
          { "prompt": "you've ever joined a meeting just to say you were there", "decoy": "you've ever run a meeting with more than ten people" },
          { "prompt": "you've ever pretended to be typing so you looked busy", "decoy": "you've ever learned a new keyboard shortcut this month" },
          { "prompt": "you've ever left your status on 'active' by wiggling the mouse", "decoy": "you've ever worked from a café for a day" }
        ],
        "count_fingers": [
          { "prompt": "how many cups of coffee you've had today", "decoy": "how many meetings you have left today" },
          { "prompt": "how many unread messages are sitting in your work chat right now", "decoy": "how many people you've messaged today" },
          { "prompt": "how many times you've said 'you're on mute' this week", "decoy": "how many days you worked from home this week" },
          { "prompt": "how many passwords you've reset this year", "decoy": "how many apps you have open right now" },
          { "prompt": "how many snacks are within arm's reach right now", "decoy": "how many pens are on your desk right now" },
          { "prompt": "how many hours of sleep you got last night, minus three", "decoy": "how many glasses of water you've had today" },
          { "prompt": "how many minutes late you were to your first meeting today", "decoy": "how many breaks you've taken today" }
        ],
        "thumbs_vote": [
          { "prompt": "Camera-off meetings are the real crime.", "decoy": "Fridays should finish at lunchtime." },
          { "prompt": "Anything that could be an email should be an email.", "decoy": "Standing desks are worth it." },
          { "prompt": "Eating lunch on camera is perfectly fine.", "decoy": "The office kitchen is the best room in the building." },
          { "prompt": "A 'quick sync' is never quick.", "decoy": "Hot desking is a great idea." },
          { "prompt": "Emojis belong in work emails.", "decoy": "Background music helps you work." },
          { "prompt": "Mondays should start at 10am.", "decoy": "Lunch breaks should be an hour long." },
          { "prompt": "Cameras on should be compulsory for every meeting.", "decoy": "Every office needs a dog." },
          { "prompt": "A four-day week would make us more productive.", "decoy": "The best ideas happen in the shower." }
        ],
        "cover_left_eye": [
          { "prompt": "you've ever read someone's screen over their shoulder", "decoy": "you've ever needed reading glasses for a spreadsheet" },
          { "prompt": "you've ever watched a show during a meeting", "decoy": "you've ever had a second monitor at home" },
          { "prompt": "you've ever pretended not to see a message so you didn't have to reply", "decoy": "you've ever turned on dark mode just because" },
          { "prompt": "you've ever looked up a colleague's old social media posts", "decoy": "you've ever changed your desktop wallpaper this month" },
          { "prompt": "you've ever rolled your eyes on camera and hoped nobody noticed", "decoy": "you've ever worn sunglasses indoors" },
          { "prompt": "you've ever stalked the calendar of someone more senior", "decoy": "you've ever colour-coded your own calendar" },
          { "prompt": "you've ever skimmed a document and said you'd read it properly", "decoy": "you've ever printed something this week" },
          { "prompt": "you've ever peeked at someone's payslip or salary", "decoy": "you've ever checked the weather before your commute" },
          { "prompt": "you've ever watched the clock for the last hour of the day", "decoy": "you've ever started work before 7am" }
        ],
        "cover_left_ear": [
          { "prompt": "you've ever had headphones in with nothing playing to avoid a chat", "decoy": "you own more than one pair of headphones" },
          { "prompt": "you've ever overheard gossip in the office kitchen and kept quiet", "decoy": "you've ever listened to a podcast at 2x speed" },
          { "prompt": "you've ever stopped listening halfway through a meeting and nodded anyway", "decoy": "you've ever played music out loud at your desk" },
          { "prompt": "you've ever let a call ring out on purpose", "decoy": "you still have a ringtone switched on" },
          { "prompt": "you've ever asked someone to repeat themselves three times and then just laughed", "decoy": "you've ever hummed during a call" },
          { "prompt": "you've ever pretended your microphone was broken", "decoy": "you've ever used a fancy microphone for calls" },
          { "prompt": "you've ever listened to music in one ear during a meeting", "decoy": "you've ever worn headphones on your commute" },
          { "prompt": "you've ever heard your name in a meeting and had no idea what the question was", "decoy": "you've ever given a speech at work" },
          { "prompt": "you've ever pretended you didn't hear the fire drill to finish an email", "decoy": "you've ever been a fire warden" }
        ],
        "cover_mouth": [
          { "prompt": "you've ever blamed 'bad Wi-Fi' to slip out of a call early", "decoy": "you've ever eaten breakfast at your desk" },
          { "prompt": "you've ever taken credit for an idea that wasn't entirely yours", "decoy": "you've ever brought baking in for the team" },
          { "prompt": "you've ever said 'per my last email' with menace", "decoy": "you've ever signed off an email with 'Cheers'" },
          { "prompt": "you've ever eaten someone else's food from the office fridge", "decoy": "you've ever labelled your food in the office fridge" },
          { "prompt": "you've ever talked about someone not realising they were on the call", "decoy": "you've ever given a presentation without slides" },
          { "prompt": "you've ever said 'I'll take a look' and never looked", "decoy": "you've ever said 'let's take this offline'" },
          { "prompt": "you've ever said 'great question' to buy time", "decoy": "you've ever asked a question at an all-hands" },
          { "prompt": "you've ever badmouthed your boss in a private chat", "decoy": "you've ever bought your boss a birthday present" },
          { "prompt": "you've ever claimed a sick day that was really a mental health day", "decoy": "you've ever taken a whole week off" }
        ]
      },
      "alibis": {
        "raise_hand": [
          { "prompt": "you've ever sung loudly in the car at a red light", "decoy": "you've ever driven for more than five hours in one go" },
          { "prompt": "you've ever pretended to know a song at a party", "decoy": "you've ever been to a music festival" },
          { "prompt": "you've ever waved back at someone who wasn't waving at you", "decoy": "you've ever bumped into someone you know overseas" },
          { "prompt": "you've ever googled yourself", "decoy": "you've ever had your name spelt wrong on a coffee cup" },
          { "prompt": "you've ever cried at an advert", "decoy": "you've ever watched a whole series in one weekend" },
          { "prompt": "you still sleep with a soft toy", "decoy": "you sleep with the window open" },
          { "prompt": "you've ever walked into a glass door", "decoy": "you've ever been to a wedding overseas" },
          { "prompt": "you've ever practised an argument in the shower", "decoy": "you've ever sung in a choir" },
          { "prompt": "you've ever got lost using a map app", "decoy": "you've ever been on a road trip" }
        ],
        "count_fingers": [
          { "prompt": "how many countries you've been to (five or more is five)", "decoy": "how many languages you can say 'hello' in (five or more is five)" },
          { "prompt": "how many pets you've had in your life", "decoy": "how many siblings you have" },
          { "prompt": "how many times you've moved house", "decoy": "how many plants are in your home" },
          { "prompt": "how many alarms you set this morning", "decoy": "how many times you checked your phone before getting up" },
          { "prompt": "how many musical instruments you've tried to learn", "decoy": "how many sports you've played in a team" },
          { "prompt": "how many takeaway meals you've had this week", "decoy": "how many times you've cooked dinner this week" },
          { "prompt": "how many times you've been to the dentist in the last two years", "decoy": "how many times you've been to the beach this year" },
          { "prompt": "how many houseplants you've accidentally killed (five or more is five)", "decoy": "how many houseplants you have right now (five or more is five)" },
          { "prompt": "how many hours you spent on your phone yesterday (five or more is five)", "decoy": "how many hours you spent outside yesterday (five or more is five)" },
          { "prompt": "how many tattoos or piercings you have", "decoy": "how many pairs of sneakers you own (five or more is five)" }
        ],
        "thumbs_vote": [
          { "prompt": "Cereal is a soup.", "decoy": "Sandwiches taste better cut into triangles." },
          { "prompt": "Socks with sandals is a fine look.", "decoy": "Hats make everyone look better." },
          { "prompt": "Cats are better than dogs.", "decoy": "Summer is better than winter." },
          { "prompt": "It's fine to recline your seat on a plane.", "decoy": "The window seat is the best seat." },
          { "prompt": "Reading the last page of a book first is acceptable.", "decoy": "Audiobooks count as reading." },
          { "prompt": "A tiramisu is a cake.", "decoy": "Pancakes are better than waffles." },
          { "prompt": "Toilet paper should hang over, not under.", "decoy": "Showers are better in the morning." },
          { "prompt": "Board games bring out the worst in people.", "decoy": "Movies were better in the 90s." }
        ],
        "cover_left_eye": [
          { "prompt": "you've ever watched a horror film through your fingers", "decoy": "you've ever been to the cinema on your own" },
          { "prompt": "you've ever peeked at your presents before your birthday", "decoy": "you've ever thrown a surprise party" },
          { "prompt": "you've ever cheated at hide and seek", "decoy": "you've ever won a board game by a mile" },
          { "prompt": "you've ever pretended to be asleep to get out of something", "decoy": "you've ever had a nap in the afternoon" },
          { "prompt": "you've ever watched the end of a film first", "decoy": "you've ever seen the same film more than five times" },
          { "prompt": "you've ever winked at a stranger", "decoy": "you've ever had your eyes tested this year" },
          { "prompt": "you've ever spoiled a film or show for someone on purpose", "decoy": "you've ever been to an outdoor cinema" },
          { "prompt": "you've ever looked at someone's shopping trolley and judged them", "decoy": "you've ever done a big shop for a party" },
          { "prompt": "you've ever taken more than ten selfies to get one good one", "decoy": "you've ever had a professional photo taken" }
        ],
        "cover_left_ear": [
          { "prompt": "you've ever misheard song lyrics and sang them out loud", "decoy": "you've ever been to a karaoke night" },
          { "prompt": "you've ever pretended to hear someone in a loud bar and just smiled", "decoy": "you've ever been to a quiz night" },
          { "prompt": "you've ever eavesdropped on strangers on a bus or train", "decoy": "you've ever caught the wrong bus or train" },
          { "prompt": "you've ever put on the same song more than ten times in a row", "decoy": "you've ever made someone a playlist" },
          { "prompt": "you've ever ignored a phone call from your parents", "decoy": "you've ever called your parents this week" },
          { "prompt": "you've ever pretended not to hear the doorbell", "decoy": "you've ever had a parcel delivered to the wrong house" },
          { "prompt": "you've ever sung the wrong words loudly and confidently", "decoy": "you've ever learned all the words to a whole album" },
          { "prompt": "you've ever turned the radio down to see better while parking", "decoy": "you've ever driven a manual car" },
          { "prompt": "you've ever let your phone ring because you didn't know the number", "decoy": "you've ever kept the same phone number for over ten years" }
        ],
        "cover_mouth": [
          { "prompt": "you've ever told a fib about your age", "decoy": "you've ever had a themed birthday party" },
          { "prompt": "you've ever eaten something that fell on the floor", "decoy": "you've ever eaten dessert first" },
          { "prompt": "you've ever said 'I'm five minutes away' when you hadn't left yet", "decoy": "you've ever arrived at a party far too early" },
          { "prompt": "you've ever regifted a present", "decoy": "you've ever made someone a present by hand" },
          { "prompt": "you've ever laughed at a joke you didn't understand", "decoy": "you've ever told a joke that got a big laugh" },
          { "prompt": "you've ever blamed a smell on the dog", "decoy": "you've ever named a pet after a food" },
          { "prompt": "you've ever eaten the last slice without asking", "decoy": "you've ever made pizza from scratch" },
          { "prompt": "you've ever pretended to like someone's baby photos", "decoy": "you've ever babysat for a friend" },
          { "prompt": "you've ever said you'd already eaten so you didn't have to share", "decoy": "you've ever cooked a three-course meal" }
        ]
      },
      "unhinged": {
        "raise_hand": [
          { "prompt": "you've ever read someone's texts over their shoulder", "decoy": "you've ever texted someone in the same room" },
          { "prompt": "you've ever faked being sick to skip a social plan", "decoy": "you've ever cancelled plans because of the weather" },
          { "prompt": "you've ever lied about having seen a film to join a conversation", "decoy": "you've ever walked out of a film halfway through" },
          { "prompt": "you've ever ghosted someone", "decoy": "you've ever had a pen pal" },
          { "prompt": "you've ever stalked an ex online", "decoy": "you've ever deleted a social media app" },
          { "prompt": "you've ever pretended to be on the phone to avoid someone", "decoy": "you've ever had a phone call that lasted over an hour" },
          { "prompt": "you'd never tell a friend their partner is bad news", "decoy": "you've ever set two friends up on a date" },
          { "prompt": "you've ever screenshotted a message to send to someone else", "decoy": "you've ever printed a photo from your phone" },
          { "prompt": "you've ever pretended to forget someone's name to seem less interested", "decoy": "you've ever been to a speed-networking event" },
          { "prompt": "you've ever had a fake argument with someone in your head and won", "decoy": "you've ever won an argument in a group chat" },
          { "prompt": "you've ever invented a prior engagement on the spot", "decoy": "you've ever had two parties on the same night" }
        ],
        "count_fingers": [
          { "prompt": "how many people in your contacts you'd never actually call", "decoy": "how many people you've called this week" },
          { "prompt": "how many lies you've told today, honestly", "decoy": "how many compliments you've given today" },
          { "prompt": "how many times you've hit snooze this week (five or more is five)", "decoy": "how many times you've exercised this week" },
          { "prompt": "how many people here you'd trust with your phone unlocked", "decoy": "how many people here you've met in person" },
          { "prompt": "how many grudges you're holding right now", "decoy": "how many birthdays you know by heart" },
          { "prompt": "how many people you've unfollowed this year without telling them (five or more is five)", "decoy": "how many new people you've followed this year (five or more is five)" },
          { "prompt": "how many exes you're still friends with online", "decoy": "how many old school friends you still talk to" },
          { "prompt": "how many group chats you've left quietly", "decoy": "how many group chats you've started" },
          { "prompt": "how many times you've Googled a symptom this month", "decoy": "how many times you've been for a walk this month" }
        ],
        "thumbs_vote": [
          { "prompt": "Reading your partner's messages is fair game.", "decoy": "Couples should share a streaming account." },
          { "prompt": "It's OK to leave a party without saying goodbye.", "decoy": "Parties are better on a Friday than a Saturday." },
          { "prompt": "Ghosting is a perfectly fine way to end things.", "decoy": "You should always bring a gift to a dinner party." },
          { "prompt": "A white lie is better than an awkward truth.", "decoy": "Handwritten cards are better than texts." },
          { "prompt": "You should split the bill evenly no matter what you ordered.", "decoy": "Tipping should be included in the price." },
          { "prompt": "Checking someone out on social media before a first date is essential.", "decoy": "First dates should be in the daytime." },
          { "prompt": "It's fine to read the group chat and not reply for a week.", "decoy": "Voice notes are better than texts." },
          { "prompt": "You should tell a friend if their haircut is bad.", "decoy": "Everyone should learn to cook five meals." },
          { "prompt": "Being 15 minutes late to a party is on time.", "decoy": "Brunch is better than dinner." }
        ],
        "cover_left_eye": [
          { "prompt": "you've ever looked through someone's bathroom cabinet at a party", "decoy": "you've ever hosted a party for more than 20 people" },
          { "prompt": "you've ever pretended not to see a friend in the street", "decoy": "you've ever walked more than 20,000 steps in a day" },
          { "prompt": "you've ever watched a stranger's argument for far too long", "decoy": "you've ever watched a sunrise on purpose" },
          { "prompt": "you've ever read a diary that wasn't yours", "decoy": "you've ever kept a diary yourself" },
          { "prompt": "you've ever looked up how much a friend paid for their house", "decoy": "you've ever painted a room in your house" },
          { "prompt": "you've ever turned a blind eye to something you definitely should have reported", "decoy": "you've ever found money on the ground" },
          { "prompt": "you've ever checked who's viewed your story more than once", "decoy": "you've ever posted a photo of your lunch" },
          { "prompt": "you've ever scrolled back years on someone's photos and accidentally liked one", "decoy": "you've ever deleted an old photo of yourself online" },
          { "prompt": "you've ever peeked at a friend's phone to see who they were texting", "decoy": "you've ever used someone else's phone to take a photo" }
        ],
        "cover_left_ear": [
          { "prompt": "you've ever pressed your ear to a wall to hear the neighbours", "decoy": "you've ever borrowed something from a neighbour" },
          { "prompt": "you've ever listened in on a phone call from another room", "decoy": "you've ever had a phone call in another language" },
          { "prompt": "you've ever heard a secret and told exactly one person", "decoy": "you've ever kept a surprise secret for over a month" },
          { "prompt": "you've ever pretended to listen to a friend's problem while texting", "decoy": "you've ever given someone advice they actually took" },
          { "prompt": "you've ever played a voice note at full volume in public by accident", "decoy": "you've ever sent a voice note longer than two minutes" },
          { "prompt": "you've ever ignored a friend's call and texted 'what's up?' straight after", "decoy": "you've ever called a friend just to chat" },
          { "prompt": "you've ever stayed on a call after it should have ended just to listen", "decoy": "you've ever recorded a podcast" },
          { "prompt": "you've ever left a voice note unplayed for over a week", "decoy": "you've ever listened to a whole audiobook in a day" },
          { "prompt": "you've ever pretended your headphones were on so you didn't have to talk to a taxi driver", "decoy": "you've ever shared a taxi with a stranger" }
        ],
        "cover_mouth": [
          { "prompt": "you've ever said 'we should catch up' with no intention of doing it", "decoy": "you've ever organised a reunion" },
          { "prompt": "you've ever lied about your weekend plans to get out of something", "decoy": "you've ever spent a weekend without your phone" },
          { "prompt": "you've ever spread a rumour that turned out to be wrong", "decoy": "you've ever written a review online" },
          { "prompt": "you've ever sent a text and immediately regretted it", "decoy": "you've ever sent a text with a typo that changed the meaning" },
          { "prompt": "you've ever pretended to like a gift to someone's face", "decoy": "you've ever kept the receipt for a gift" },
          { "prompt": "you've ever told someone their cooking was great when it wasn't", "decoy": "you've ever cooked for more than eight people" },
          { "prompt": "you've ever told a story so many times you're not sure what really happened", "decoy": "you've ever written a short story" },
          { "prompt": "you've ever said 'I'm fine' while very clearly not fine", "decoy": "you've ever done a whole day of self-care" },
          { "prompt": "you've ever kept a gift card for years and never used it", "decoy": "you've ever given a gift card as a present" }
        ]
      }
    }
  };;

  const ACTION_IDS = DATA.ACTIONS.map((a) => a.id);
  const PACK_IDS = DATA.PACKS.map((p) => p.id);
  const action = (id) => DATA.ACTIONS.find((a) => a.id === id) || null;
  const pack = (id) => DATA.PACKS.find((p) => p.id === id) || null;

  // Every case as { pack, action, index } (the deck the host shuffles), optionally only some packs or one action.
  function listCases({ packs = PACK_IDS, actions = ACTION_IDS } = {}) {
    const out = [];
    packs.forEach((p) => actions.forEach((a) => ((DATA.CASES[p] || {})[a] || []).forEach((_, index) => out.push({ pack: p, action: a, index }))));
    return out;
  }
  const caseAt = (ref) => (ref && DATA.CASES[ref.pack] && DATA.CASES[ref.pack][ref.action] ? DATA.CASES[ref.pack][ref.action][ref.index] || null : null);

  // The full line for a prompt: "Raise your hand if you've ever..." (counting and thumbs prompts are already whole).
  function fullText(actionId, text) {
    const a = action(actionId);
    if (!a || !text) return text || '';
    if (actionId === 'count_fingers') return `Show with your fingers ${text}.`;
    // A hot take: thumbs up if you agree, down if you don't, sideways if you can't decide.
    if (actionId === 'thumbs_vote') return `Thumbs up, down or sideways: ${text}`;
    return `${a.cue.replace(/\.\.\.$/, '')} ${text}.`;
  }

  return { DATA, ACTIONS: DATA.ACTIONS, PACKS: DATA.PACKS, CASES: DATA.CASES, ACTION_IDS, PACK_IDS, action, pack, listCases, caseAt, fullText };
});
