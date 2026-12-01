// Offline 2-minute tasks. Gemini replaces these with personal ones in phase 3.
export const QUICK_TASKS = [
  'Stand up, drink a full glass of water, and sit back down.',
  'Write down the one thing you are avoiding right now. Just the name of it.',
  'Open the thing you need to study and read only the first paragraph.',
  'Take five things off your desk or bed and put them where they belong.',
  'Do 15 squats. Slowly.',
  'Put your phone in another room for the next 2 minutes and look out a window.',
  'Write the very first sentence of whatever you need to make.',
  'Open Notes in Prime and list 3 tiny steps for your next task.',
  'Text someone you have not talked to in a while. Just "hey, how are you?"',
  'Wash your face with cold water.',
  'Close every tab and app you do not need right now.',
  'Set out everything you need for your next task, so starting is easy.',
  'Stretch your arms, neck and back. Slowly, for the full 2 minutes.',
  'Pick one song you love and just listen to it. Eyes closed, no phone.',
  'Make your bed, or fix one thing in your room that bugs you.',
  'Write down three things you want to do this week. Anything counts.',
  'Go outside or open a window and take ten slow breaths.',
  'Draw something small on paper. It does not need to be good.',
];

export function pickTask(previous?: string) {
  const options = QUICK_TASKS.filter((t) => t !== previous);
  return options[Math.floor(Math.random() * options.length)];
}
