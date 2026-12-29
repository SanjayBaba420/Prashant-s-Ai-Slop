// What people say to you, what they think of you at the end, and what the paper prints.
const VOICES = (() => {
  'use strict';
  const D = typeof DATA !== 'undefined' ? DATA : require('./data.js');

  // levels: cold to devoted (Kido: unnoticed to wanted). {r}: the rival a sponsor took in.
  // end: [won and close, won and distant, lost and close, lost and distant]. own: this sponsor took you in.
  const text = {
    morita: {
      levels: [
        ['You\'re standing where the crates go.', 'Don\'t know you. Don\'t need to yet.', 'Clever talk is worth nothing on this dock. Stand your ground somewhere, then come back.'],
        ['Heard your name once. Once is not much.', 'You didn\'t run. Good. Most of them run.', 'Guts first. Then loyalty. The rest is for people in offices.'],
        ['The men make room for you now. They don\'t do that to be polite.', 'You drink like a clerk, but you stand like a docker.', 'Keep on like this. I forget people who go quiet.'],
        ['You want to ask me something. Ask it.', 'I\'ve carried worse than you for twenty years. Ask, and we\'ll see what you\'re made of.', 'My door is open. It\'s a warehouse door, so it\'s a big one.'],
      ],
      hurt: 'You\'re leaking on my dock. Go and lie down.',
      broke: 'You look hungry. Carry something for ten hours and eat.',
      hot: 'Police everywhere you go. That detective is down here Fridays. Don\'t be.',
      rat: 'Somebody has been talking to the police. If I find out who, they swim home.',
      taken: ['I took {r}. It\'s done. Don\'t stand there looking at me.', 'One place, and {r} has it. Find another boss.', 'You were all right. {r} got here first.'],
      own: 'Morita hands you a pair of work gloves and a cup of sake. From Morita, that is a speech.',
      end: ['Morita says another family got a good pair of hands. Then he goes back to counting crates.', 'Morita heard you were taken in. He asked by whom, and then who you were.', 'Morita says you should have been a docker. He means it kindly.', 'Morita does not remember you. The crates have been heavy this year.'],
    },
    sakaki: {
      levels: [
        ['How kind of you to call. The tea will be ready some other day.', 'Forgive an old man. I have not had occasion to learn your name.', 'People tell me what they earned. I always hope to hear who they stood beside.'],
        ['I believe someone mentioned you. It was not unkind.', 'You took your shoes off without being told. One notices.', 'A brave person is useful. A faithful one is invited back.'],
        ['The good cups today, I think.', 'I found myself speaking well of you on Sunday, up at the temple. It surprised us both.', 'My late brother kept his word as you do. It was inconvenient for him too.'],
        ['There is a question you are too polite to ask. I am too polite to mention it.', 'If you were to ask something of me, I would not find it sudden.', 'I have had a cushion put out for you. It would be a pity to put it away.'],
      ],
      hurt: 'Please, sit. One should not bow with an injury like that.',
      broke: 'You will take some rice cakes home. My housekeeper makes too many, as of this moment.',
      hot: 'A detective asked after your health. I said I hoped you were resting.',
      rat: 'One hears that somebody speaks to the police. Such a lonely habit. More tea?',
      taken: ['I have given my word to {r}. You would think less of me if I took it back.', 'The house has gained {r} this season. I hope you will still visit.', 'I am sorry. {r} now has the cushion that might have been yours.'],
      own: 'Sakaki pours for you with both hands. He has already told the temple to expect you.',
      end: ['Sakaki sends a gift to your new family, chosen with care. The note says he is only a little envious.', 'Sakaki congratulates your new family on its courage in choosing you.', 'Sakaki keeps your cup on the shelf. He tells visitors it is waiting for someone.', 'Sakaki regrets how it ended for you. He began regretting it quite early.'],
    },
    shindo: {
      levels: [
        ['You have ninety seconds. You have used four of them on the door.', 'Your value to me today is zero. I say that without malice. Zero is a starting point.', 'Three points for earning, two for wits, none for bravery. That is my whole system.'],
        ['You are a small number, but you have started to move.', 'I opened a page for you. One page, one side.', 'Twenty thousand a week in rent, and you still bought a decent tie. I respect one of those.'],
        ['My last three bets lost four percent. You are up. Continue.', 'I have moved you from expenses to investments.', 'I lose a little interest in everybody every five days. Do not take it personally. Do take it seriously.'],
        ['Sixty is my threshold. You have met it. Make your proposal.', 'I ran your figures twice and got the same answer. Ask me.', 'One vacancy, one candidate I would sign for. Ask before the rate changes.'],
      ],
      hurt: 'You are running at three quarters of capacity. Rest is cheaper than repair.',
      broke: 'I can see the bottom of your wallet from here. Miss three rents and the account closes.',
      hot: 'Your police exposure is seventy percent or worse. The detective is on the Heights every Sunday. So am I. Think.',
      rat: 'Someone is giving information away for free. I dislike the second part most.',
      taken: ['The position is filled. {r} came in ahead of you. The margin was not large.', 'I signed {r}. One vacancy, minus one, is none.', 'You were my second choice of three. {r} was the first.'],
      own: 'Shindo files your page under assets. He has given you a desk, a key and a target.',
      end: ['Shindo calculates what losing you will cost him over ten years. He circles the figure twice.', 'Shindo notes that somebody else paid for you. He calls it a saving.', 'Shindo writes you off at a loss, and it takes him most of an afternoon.', 'Shindo closes your page. There was still plenty of room on it.'],
    },
    kuga: {
      levels: [
        ['Let me guess. You are tough and you work hard. I am asleep already.', 'Do something I did not see coming. I will wait. Not long.', 'Loyal, are you? Lovely. Tell Sakaki. I like clever.'],
        ['Oh, it\'s you. I had money on you leaving in your first week.', 'Somebody told me a story about you, and I stayed until the end of it.', 'Better. I only guessed half of what you did this week.'],
        ['Sit there, where I can see your face. It has started lying properly.', 'My men have a pool on what you do next. I lost. I was thrilled.', 'You are becoming fun. Be careful, I break fun things.'],
        ['You have been wanting to ask me something for days. The suspense is adorable.', 'Ask me. I might even say yes before you finish.', 'I had a speech ready to turn you down. Shame, it was very good.'],
      ],
      hurt: 'That is a terrible bruise. Tell me the other one looks like a painting.',
      broke: 'You are looking at my sandwich the way I look at the fourth race.',
      hot: 'A detective knows your birthday. I don\'t even know your birthday.',
      rat: 'There is a little bird singing to the police. I love a guessing game. Don\'t you?',
      taken: ['I picked {r}. Don\'t sulk, it suits you too well.', '{r} surprised me first. You were a very close second to boredom.', 'My chair is taken. {r} is sitting in it, badly.'],
      own: 'Kuga claims he knew from the first day. He lost a good deal of money betting otherwise.',
      end: ['Kuga sends flowers to your new family, with a card that says "Thieves".', 'Kuga hears who took you in and laughs for longer than is polite.', 'Kuga bet on you to the end. He pays up without a joke, which worries his men.', 'Kuga says he saw it coming. It is the worst thing he says about anybody.'],
    },
    kenji: {
      levels: [
        ['I shared my lunch with you on that train. I keep thinking about that.', 'No, it\'s fine. I\'m not angry. I had a list of things to say, but I lost it.', 'I\'d still pull you out of the harbour. I\'d just complain while I did it.'],
        ['Same train, same day, and look at us! What was I saying?', 'I found a place that does noodles after midnight. I can\'t remember where. It was amazing.', 'You\'re after a family too, right? Good. I mean, not good. You know what I mean.'],
        ['I told my mother about you. She says to eat more. She says that to me too.', 'First one of us with money buys dinner. Shake on it. Other hand, that one\'s sticky.', 'I bought you an umbrella. Then I left it somewhere. But I did buy it.'],
        ['I\'d rather lose to you than win against somebody I don\'t like. Don\'t repeat that.', 'If anyone asks, you\'re my family. I wrote it on a form and everything.', 'When it goes wrong, call me first. I\'ll be late, but I\'ll come.'],
      ],
      hurt: 'You\'re hurt! Sit down. No, not there, that\'s my soup.',
      broke: 'I\'ve got half a bun and some coins. The coins are foreign, I think. Take the bun.',
      hot: 'A detective asked me about you. I talked about fishing for an hour. He left first.',
      rat: 'People say someone\'s been talking to the police. I said it wasn\'t you. I said it quite fast.',
      end: ['Kenji cried at the news, then denied it, then bought a round he could not pay for.', 'Kenji is glad for you. He says so twice, and does not ask when he will see you.', 'Kenji packs you a lunch for wherever you are going. He has forgotten the chopsticks.', 'Kenji looks for you at the noodle place, then remembers he had decided not to.'],
    },
    ryo: {
      levels: [
        ['No hard feelings. I wrote them all down so I wouldn\'t have to carry them.', 'You owe me one. I\'m in no rush. It grows nicely on its own.', 'Always a pleasure. I say that to everyone, but listen to how I said it.'],
        ['There you are. I was just saying nice things about you to someone useful.', 'We should help each other. I\'ll let you know when it\'s your turn.', 'Good shoes. New? No? Well, you wear them beautifully.'],
        ['I told a small lie for you yesterday. No charge. Consider it a sample.', 'I like you. It\'s very inconvenient, professionally.', 'You\'re the only one here I don\'t have to smile at. So I\'ve stopped.'],
        ['I tore up your page. There was a page. It doesn\'t matter now.', 'If I had to lose to somebody, I\'d choose you. I\'d still choose not to lose.', 'Ask me for anything. I won\'t write it down.'],
      ],
      hurt: 'You look wonderful. Really. Which side did it happen on?',
      broke: 'Dinner is on me. You can pay me back when you\'re somebody.',
      hot: 'Would you mind walking a little behind me? Your detective has such a direct stare.',
      rat: 'Someone is whispering to the police. I\'d hate for people to think it was you. They might.',
      end: ['Ryo sends a very good watch and no bill. He has never done that before.', 'Ryo congratulates you warmly and adds your new family to his list of friends.', 'Ryo pays your last bar tab and tells nobody. It annoys him all week.', 'Ryo says it was always a pleasure. Then he crosses out a name.'],
    },
    kido: {
      levels: [
        ['Good evening. Just passing. I pass by here a good deal.', 'New in town? Welcome. How are you spelling that?', 'You have a clean page in my notebook. I like a clean page.'],
        ['We keep meeting. I put it down to the size of the city.', 'I have heard two versions of your week. I enjoyed both.', 'No hurry. I only wanted to see which way you would walk.'],
        ['I bought a second notebook. You can take that as a compliment.', 'You could stay home for a day. I would have so much less to write.', 'My wife asks who you are. I told her, a long book.'],
        ['I have the pen out, you see. I hardly ever have to wait once the pen is out.', 'Eat something warm tonight. Our food at the station is not good.', 'I have been patient. I would like you to remember that I was patient.'],
      ],
      hurt: 'That looks painful. Did you fall? People fall so often in this city.',
      broke: 'Rent is hard this year. A hungry person makes mistakes. I am in no hurry.',
      rat: 'Thank you for our talk. I wrote it down, but not your name. Not yet.',
      end: ['Kido starts a new green notebook. Your name is on the first page, and he has left room.', 'Kido hears that you found a position. He sharpens a pencil and says nothing.', 'Kido reads your pages one last time. He tells Baba he will miss the writing.', 'Kido closes the green notebook on your name and starts a clean page for somebody else.'],
    },
    suzu: {
      levels: [
        ['The bar is full. Yes, I can see the empty stools too.', 'I heard what you did. Then I heard it again, from people who like you.', 'Water is free. The glass is extra.'],
        ['First drink you pay for. The second depends on how you tell it.', 'Tell me nothing. I\'ll know by Thursday anyway.', 'Every story walks out of here one district a day. It arrives thinner, like all of us.'],
        ['I corrected somebody\'s story about you tonight. You came out taller.', 'Your stool wobbles. I could fix it, but then anyone would sit there.', 'Somebody asked if you were trouble. I said only on weekdays.'],
        ['I closed early so you could sit down. Don\'t make it mean anything.', 'I have heard everything about you, and here I am, still pouring.', 'If this city turns on you, come in the back. Mind the step. Everyone forgets the step.'],
      ],
      hurt: 'I\'d ask what happened, but I heard it an hour ago with sound effects.',
      broke: 'Put your coins away, they\'re making me sad. There\'s curry.',
      hot: 'Detective Kido is on this street Wednesdays and Thursdays. Come on another day, would you?',
      rat: 'They say somebody in this city talks to the police. I nearly dropped a glass. Nearly.',
      end: ['Suzu tells the story of how you got in every night. In her version, she did most of it.', 'Suzu raises a glass when she hears. Then she checks whether you ever paid for yours.', 'Suzu keeps your stool empty for a week. It wobbles, but that is not why.', 'Suzu heard it was over before you did. She has already sold the story.'],
    },
    hori: {
      levels: [
        ['No comment? Good. I have none for you either.', 'Deadline. Door. Thank you.', 'I spell names right for people I like. We\'ll see.'],
        ['Two minutes. Start with the ending.', 'Who, where, when. I\'ll work out the why.', 'You\'re not news yet. You\'re a paragraph. Page nine.'],
        ['I cut your name from a piece. You owe me lunch. A quick one.', 'Sit. Talk. I\'ll stop typing for this.', 'My editor asked for a name. I gave him the weather.'],
        ['I trust you. Don\'t quote me, I\'d have to check the source.', 'If you ever want it told properly, call me. Any hour. I\'m up.', 'Best story in the city, and I can\'t print it. I\'m furious. More coffee?'],
      ],
      hurt: 'You\'re bleeding on tomorrow\'s front page. Who did it? Never mind, sit.',
      broke: 'You look broke. Off the record? Fine. Eat my sandwich.',
      hot: 'Kido is at Station Front Mondays and Tuesdays. So am I. Pick another day.',
      rat: 'Someone\'s feeding the police. Not my source. I checked. Is it yours?',
      end: ['Hori types your whole story in one night. Then she locks it in a drawer and goes home.', 'Hori has a file on you now. She labels it neatly and moves on to the harbour budget.', 'Hori writes three lines about you and cuts none of them. For Hori, that is mourning.', 'Hori had a space for you on page nine. It went to a flower show.'],
    },
    baba: {
      levels: [
        ['Whatever it is, please do it in someone else\'s district.', 'I would have to stand up to deal with you. Think about that.', 'I had a quiet morning. Then I saw you.'],
        ['Two years to my pension. Kindly do nothing interesting.', 'Headquarters is just up here. It hears whatever reaches this hill. I only hear my knees.', 'You\'re the new one. There is always a new one. Sit, if you must.'],
        ['I saw you last night. That is to say, I was looking at the moon.', 'Have some barley tea. I made it this morning, or possibly yesterday.', 'You ask how my back is. Nobody at headquarters asks how my back is.'],
        ['When I retire, come and fish. I won\'t ask what you did all week.', 'I lost a form with your name on it. I am getting very old.', 'My daughter never calls. You bring rice crackers. I notice these things.'],
      ],
      hurt: 'Oh dear. If I ask about that, there is a form. Did you slip?',
      broke: 'They pay me very little, and still I feel rich beside you. Take an orange.',
      hot: 'Your name is on every desk upstairs. Stay home for a day. It does help.',
      rat: 'Someone talks to Kido now. I don\'t want to know who. It would be so much writing.',
      end: ['Baba hears you were taken in, sighs, and is careful not to write down that he is pleased.', 'Baba hopes your new family lives in another officer\'s district.', 'Baba saves you a place on the river bank. He says the fish are in no hurry either.', 'Baba crosses you off his worries. It is still a long list, and he takes a nap.'],
    },
    enoki: {
      levels: [
        ['The clinic is open to everyone. I regret that policy occasionally.', 'I treat what is in front of me. I need not enjoy it.', 'Sit there. No, further away.'],
        ['You are upright. That puts you ahead of most of my visitors.', 'I don\'t ask how it happened. I do ask that it happen less.', 'The skeleton in the corner also thought it would be fine by Monday.'],
        ['I saved you the good chair. It is the one with four legs.', 'Your health is excellent. I find that suspicious in this district.', 'You visit when nothing is broken. It confuses my nurse.'],
        ['I have your blood type on the wall beside the telephone. Sentiment, obviously.', 'I have patched up half this waterfront. You are the one I would mind losing.', 'My wife has started setting a place for you. I advise against the fish.'],
      ],
      hurt: 'One full day in bed takes two more off the healing. Medicine\'s best kept secret.',
      broke: 'My fee is whatever you have. I see. Then my fee is conversation.',
      hot: 'A policeman admired my waiting room at length. He was not ill. He was asking about you.',
      rat: 'People here have stopped talking when the door opens. Somebody has been to the police, I gather.',
      end: ['Enoki sends your new family a full first aid kit. He describes it as optimism.', 'Enoki notes your new career and orders more bandages.', 'Enoki posts you a box of medicine, carefully labelled. The last label only says "Write".', 'Enoki files your card under "Discharged". It is a short drawer.'],
    },
    nobu: {
      levels: [
        ['No cabs. All out. That one? That one\'s broken. They\'re all broken, terrible day.', 'My drivers talk, you know, and lately they talk about you, and not nicely.', 'You could walk. It\'s a lovely city to walk away in.'],
        ['Kurohama, twelve districts, I can do it blindfolded. I did once. Never again. Where to?', 'My drivers save their short cuts for friends. We could be friends. I\'m very easy.', 'Car six saw a man chase his own hat to the Docks. Anyway, how are you?'],
        ['I kept car four for you. It smells of melon, long story, do you want it?', 'I told my drivers you\'re all right. Then I told my barber. Then his wife.', 'Sit, sit, the radio\'s quiet. Did I tell you about the goat? I must have.'],
        ['You get the short cuts now. All of them. Even the one through the laundry.', 'I\'d drive you myself, and I haven\'t driven since the incident with the goat.', 'Any hour, any weather, you ring and I pick up. My wife knows your voice.'],
      ],
      hurt: 'Look at you! Back seat, lie down, mind the upholstery. Dr Enoki\'s at Canal Works.',
      broke: 'Ten hours\' day labour, nine thousand yen, any district. My cousin does it. Hates it. Pays, though.',
      hot: 'Two of my drivers got asked about you today. Two! One\'s never been asked anything in his life.',
      rat: 'Everyone\'s gone quiet in the cabs. Somebody\'s talking to the police, they say. Quiet! In my cabs!',
      end: ['Nobu tells every passenger he knew you when you walked. Some of them have heard it twice this week.', 'Nobu says you always seemed the type. He says it about everyone, so he is often right.', 'Nobu keeps car four free for the day you come back. For once, he does not explain.', 'Nobu asks the drivers if anyone saw you go. Nobody did. He talks about the rain instead.'],
    },
    tani: {
      levels: [
        ['We open at nine and close at six. For you, it is always ten past.', 'I have it written down. The date, the hour and what you said.', 'Do not lean on the glass. It cost more than you have.'],
        ['You are four minutes early. That is better than late, by eight minutes.', 'I give a fair price once. I do not give it twice.', 'Sign here, here and here. Neatly, please.'],
        ['I have rounded up. By one yen. Do not grow used to it.', 'You returned my pen on Tuesday. Eleven people this year did not.', 'I put your things on the second shelf. The second shelf is dusted daily.'],
        ['I have not counted your money. I want you to understand what that means.', 'There is a spare key behind the third clock. The third, not the second.', 'I have been in this shop thirty-one years. I have left the counter for two people.'],
      ],
      hurt: 'You are favouring one side. Sit on the left chair. The right one is for sale.',
      broke: 'Rent is twenty thousand, every seventh day. You do not have it. Do the sum again.',
      hot: 'Two police enquiries about you, both before noon. I answered exactly what was asked, and not one word more.',
      rat: 'Somebody is informing. I know the price of most things in this city. That one is high.',
      end: ['Mrs Tani closes the shop for eleven minutes to wish you well. It has not happened since 1971.', 'Mrs Tani notes the date you were taken in. She still has your unpaid ticket, number 408.', 'Mrs Tani holds your things past the ninety days. She tells nobody she has done so.', 'Mrs Tani closes your account. It balances exactly, and she is satisfied.'],
    },
    oda: {
      levels: [
        ['Gym\'s for people who listen. Come back when that\'s you.', 'I\'ve seen your sort of footwork. It ends face down.', 'Hmph. Mop\'s over there, if you came to be sorry.'],
        ['Hands up. Higher. You hold them like you\'re carrying shopping.', 'You\'ll do the skipping rope first. Everyone hates it. That\'s how I know it works.', 'You want a family? Learn to stand up first. Takes about a year.'],
        ['You\'re dropping your left. Less than last week. Don\'t smile, you\'re still dropping it.', 'There\'s stew on the back burner. Eat before you train, not after. After, you won\'t want it.', 'I\'ve taught faster. Haven\'t taught many who came back every time.'],
        ['I\'ve been to enough funerals. Don\'t you dare put me at the front of another.', 'That locker\'s yours. I painted your name on it. Badly. Leave it alone.', 'You don\'t need to win for me. Just walk back in through that door.'],
      ],
      hurt: 'No fighting till that heals. You\'re much easier to beat like this, and I\'d know.',
      broke: 'When did you last eat? That long? Sit. Don\'t argue with a man holding a ladle.',
      hot: 'That detective walks the Market on Saturdays. Train another day. And stay home for once.',
      rat: 'Word is someone\'s talking to the police. I don\'t teach that here. That\'s all I\'ll say.',
      end: ['Oda grunts when he hears, and trains nobody for the rest of the day. Your locker stays yours.', 'Oda says they will find out about your left hand soon enough.', 'Oda leaves the gym light on late all that week. He says the switch is broken.', 'Oda wipes your name off the training board. He does it slowly, but he does it.'],
    },
  };

  const headlines = {
    oath: {
      morita: 'Shiranami-kai toasts a newcomer at the Docks; unloading resumes three hours late.',
      sakaki: 'Hayase-gumi elder hosts quiet ceremony in Old Town; guests decline to say for whom.',
      shindo: 'Togane-kai firm in Bayside Towers announces one new appointment and no further details.',
      kuga: 'Card rooms near the Market close for one night to welcome a guest nobody will name.',
    },
    season: 'Summer ends, visitors leave, and the last train out of Kurohama is reported half empty.',
    rent: 'Room to let, twenty thousand yen a week, last tenant left suddenly; landlord asks for regular habits.',
    prison: 'Police confirm a second arrest and a long sentence; Detective Kido offers no comment and a small smile.',
    taken: 'City\'s families are said to be full for the year; hopefuls advised to try the fish trade.',
  };

  const isSponsor = id => D.people[id].type === 'sponsor';

  function level(s, id) {
    const you = s.actors.you;
    if (id === 'kido') return [25, 50, 75].filter(n => you.heat >= n).length;
    if (isSponsor(id)) return [15, 35, D.NEED].filter(n => you.respect[id] >= n).length;
    return [0, 30, 60].filter(n => s.people[id].loy >= n).length;
  }

  function line(s, id) {
    const t = text[id], you = s.actors.you, taken = s.people[id].taken;
    const day = Math.floor(s.hour / 24);
    // The extra day / 3 stops a visit every third day from hearing the same line each time.
    const pick = list => list[(day + Math.floor(day / 3) + Object.keys(text).indexOf(id)) % list.length];
    const extras = [
      you.hurtUntil > s.hour && t.hurt,
      you.money < D.RENT / 2 && t.broke,
      you.heat >= 70 && t.hot,
      s.flags.rat && t.rat,
    ].filter(Boolean);
    if (extras.length && day % 2 === 0) return pick(extras);
    if (taken && taken !== 'you') return pick(t.taken).replace('{r}', D.people[taken].name);
    return pick(t.levels[level(s, id)]);
  }

  function epilogue(s, id) {
    const t = text[id];
    if (s.over.win && s.over.member === id) return t.own;
    return t.end[(s.over.win ? 0 : 2) + (level(s, id) >= 2 ? 0 : 1)];
  }

  function headline(s) {
    const h = headlines[s.over.reason];
    return s.over.reason === 'oath' ? h[s.over.member] : h;
  }

  return { text, headlines, line, epilogue, headline };
})();
if (typeof module !== 'undefined') module.exports = VOICES;
