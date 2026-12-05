/* Lychgate Reply demo assistant: rule-based, runs entirely in the browser.
   No network calls, no cookies, no storage. Demo data for the fictional "Thistlewick Barn". */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.VenueBot = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var VENUE = {
    name: 'Thistlewick Barn',
    short: 'Thistlewick',
    phone: '01632 960 123',
    email: 'enquiries@thistlewick-barn.example',
    teamHours: 'Monday to Saturday, 9am to 5pm'
  };

  // Team office hours in Europe/London: day index (0 = Sunday) -> [open, close]
  var HOURS = { 0: null, 1: [9, 17], 2: [9, 17], 3: [9, 17], 4: [9, 17], 5: [9, 17], 6: [9, 17] };
  var DAYNAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  var BUDGETS = ['Under £6,000', '£6,000 to £9,000', '£9,000 to £12,000', 'Over £12,000', 'Not sure yet'];
  var VIEWINGS = ['Weekday daytime', 'Weekday evening', 'Saturday morning', 'Sunday', 'Any time suits'];

  var PRICES = [
    ['Midweek Gathering', 'Monday to Thursday, up to 60 day guests', 'from £4,800'],
    ['Twilight Evening', 'Friday or Sunday, 4pm to midnight, up to 50 guests', 'from £5,900'],
    ['Weekend Exclusive', 'Friday to Sunday, farmhouse for two nights, up to 90 day guests', 'from £9,800']
  ];

  function londonNow(d) {
    d = d || new Date();
    var parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/London', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false
    }).formatToParts(d);
    var o = {};
    parts.forEach(function (p) { o[p.type] = p.value; });
    var map = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    var h = parseInt(o.hour, 10) % 24, m = parseInt(o.minute, 10);
    return { day: map[o.weekday], hour: h + m / 60, hh: o.hour, mm: o.minute };
  }

  function fmtHour(x) {
    var h = Math.floor(x), m = Math.round((x - h) * 60);
    var suffix = h >= 12 ? 'pm' : 'am';
    var h12 = h % 12 === 0 ? 12 : h % 12;
    return h12 + (m ? ':' + (m < 10 ? '0' : '') + m : '') + suffix;
  }

  function status(t) {
    var today = HOURS[t.day];
    if (today && t.hour >= today[0] && t.hour < today[1]) {
      return { open: true, text: 'The team is in the office until ' + fmtHour(today[1]) + ' today.' };
    }
    if (today && t.hour < today[0]) {
      return { open: false, text: 'The team is out of the office at the moment and back at ' + fmtHour(today[0]) + ' today.' };
    }
    for (var i = 1; i <= 7; i++) {
      var nd = (t.day + i) % 7;
      if (HOURS[nd]) {
        var label = i === 1 ? 'tomorrow' : DAYNAMES[nd];
        return { open: false, text: 'The team is out of the office at the moment and back ' + label + ' at ' + fmtHour(HOURS[nd][0]) + '.' };
      }
    }
    return { open: false, text: 'The team is out of the office at the moment.' };
  }

  function validPhone(s) {
    var p = s.replace(/[\s\-().]/g, '');
    if (/^(\+44|0044)/.test(p)) p = '0' + p.replace(/^(\+44|0044)/, '').replace(/^0/, '');
    if (!/^0(7\d{9}|[123]\d{8,9})$/.test(p)) return null;
    return fmtPhone(p);
  }
  function fmtPhone(p) {
    if (/^07\d{9}$/.test(p)) return p.slice(0, 5) + ' ' + p.slice(5);
    if (/^0(20|23|24|28|29)\d{8}$/.test(p)) return p.slice(0, 3) + ' ' + p.slice(3, 7) + ' ' + p.slice(7);
    if (/^0(1\d1|11\d)\d{7}$/.test(p)) return p.slice(0, 4) + ' ' + p.slice(4, 7) + ' ' + p.slice(7);
    return p.length === 11 ? p.slice(0, 5) + ' ' + p.slice(5) : p;
  }
  function validEmail(s) {
    s = s.trim();
    return /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[A-Za-z]{2,}$/.test(s) && s.length <= 120 ? s : null;
  }
  function cleanNames(s) {
    s = s.trim().replace(/\s+/g, ' ');
    s = s.replace(/^\s*(hi|hello|hey)[,!. ]*/i, '').replace(/^\s*(we are|we're|i am|i'm|it's|its|this is|our names are|names are|my name is|we’re|i’m)\s+/i, '').replace(/[.!]+$/, '');
    if (s.length < 2 || s.length > 80) return null;
    if (/@|\d{3,}|https?:|www\./i.test(s)) return null;
    if (!/[A-Za-z\u00C0-\u024F]/.test(s)) return null;
    return s;
  }
  function guestNumber(s) {
    var m = String(s).replace(/,/g, '').match(/\d+/g);
    if (!m) return null;
    var n = parseInt(m[0], 10);
    if (m.length > 1 && /(to|-|–|or|and|between)/i.test(s)) n = Math.max(n, parseInt(m[1], 10));
    return n >= 2 && n <= 400 ? n : null;
  }

  var MONTHS = 'january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec';
  var SEASONS = 'spring|summer|autumn|fall|winter';
  function parseWhen(raw) {
    var s = raw.toLowerCase();
    var year = (s.match(/\b(20[2-3]\d)\b/) || [])[1] || '';
    var mon = (s.match(new RegExp('\\b(' + MONTHS + ')\\b')) || [])[1] || '';
    var sea = (s.match(new RegExp('\\b(' + SEASONS + ')\\b')) || [])[1] || '';
    var day = (s.match(/\b(mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?\b/) || [])[1] || '';
    var dom = (s.match(/\b([0-3]?\d)(?:st|nd|rd|th)\b/) || [])[1] || '';
    return { year: year, month: mon, season: sea, weekday: day, dom: dom, any: !!(year || mon || sea || day || dom) };
  }

  function has(re, s) { return re.test(s); }
  function refNumber() { return 'TB-' + Math.floor(1000 + Math.random() * 9000); }

  function createBot(opts) {
    opts = opts || {};
    var nowFn = opts.now || function () { return new Date(); };
    var lead = null, step = null, done = false, topics = [], flow = 'enquiry', lastDate = '';

    function t() { return londonNow(nowFn()); }
    function msg(text, quick, extra) {
      var m = { from: 'bot', text: text };
      if (quick) m.quick = quick;
      if (extra) for (var k in extra) m[k] = extra[k];
      return m;
    }
    function note(topic) { if (topics.indexOf(topic) < 0) topics.push(topic); }

    var MAIN = ['Price guide', 'Is my date free?', 'How many guests?', 'Catering and drinks', 'Where can guests stay?', 'Arrange a viewing'];
    var MORE = ['Price guide', 'Catering and drinks', 'Where can guests stay?', 'Parking and travel', 'Arrange a viewing'];

    function resetLead() {
      lead = { names: '', when: '', guests: '', budget: '', email: '', phone: '', viewing: '', consent: false, editing: false };
      step = null; done = false; flow = 'enquiry';
    }

    function greeting() {
      var s = status(t());
      var intro = 'Hello, and welcome to ' + VENUE.name + '. I’m the venue’s automated assistant, not a person. ';
      var help = 'I can answer questions about the barn, our price guide and the day itself, and I can pass your enquiry to the team, who reply to every couple personally.';
      var extra = s.open ? '' : ' ' + s.text + ' You can still ask me anything, and I’ll make sure your enquiry is waiting for them.';
      return [msg(intro + help + extra, MAIN)];
    }

    // ---------- answers ----------
    function faq(s, raw) {
      var ask = ['Arrange a viewing', 'Ask something else'];

      if (has(/\b(thanks|thank you|cheers|brilliant|lovely|perfect)\b/, s) && s.length < 40) {
        return msg('You’re very welcome. Is there anything else you’d like to know about ' + VENUE.short + '?', MAIN);
      }
      if (has(/\b(bye|goodbye|that'?s all|nothing else|no thanks?)\b/, s) && s.length < 30) {
        return msg('Lovely to chat. If you’d like the team to follow up, I can take your details at any point. Have a wonderful day.', ['Arrange a viewing']);
      }
      if (has(/\b(are you (a )?(real|human|robot|bot|ai|person)|am i (talking|speaking|chatting)|is this (a )?(real|human|bot))\b/, s)) {
        return msg('I’m an automated assistant for ' + VENUE.name + ', not a person. I answer from the venue’s own information, I don’t make anything up, and a real member of the team reads every enquiry I pass on.', MAIN);
      }
      if (has(/\b(complain|complaint|refund|discount|negotiat|cheaper|haggle|contract|cancel|cancellation|insurance|legal|terms|unhappy|problem with)\b/, s)) {
        note('Needs a personal reply');
        return msg('That’s one for the team rather than for me. I’ll flag it so a person replies to you directly. Shall I take your details?', ['Yes, take my details', 'Back to questions'], { intent: 'flag' });
      }
      if (has(/\b(insta|instagram|whatsapp|facebook|messenger|text message|sms)\b/, s)) {
        return msg('This assistant lives on the venue’s website. The team replies to enquiries by email and phone, and I can pass yours on right now.', ask);
      }
      if (has(/\b(deposit|payment plan|pay in instalments|instalment|balance due|when do we pay)\b/, s)) {
        note('Deposit and payments');
        return msg('Deposit and payment dates are set out in your written quote, and I don’t want to quote them from memory. I can pass the question to the team, or you can ask on a viewing.', ask);
      }
      var dateWord = /\b(date|dates|saturday|sunday|friday|monday|tuesday|wednesday|thursday|january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec|spring|summer|autumn|winter|20[2-3]\d)\b/;
      var availWord = /\b(free|available|availability|booked|taken|open|got|have|space|spare)\b/;
      if (dateWord.test(s) && availWord.test(s) && !has(/\b(price|cost|how much|package|quote)\b/, s)) {
        note('Date availability');
        var w = parseWhen(raw);
        var said = raw.trim().replace(/\s+/g, ' ');
        if (said.length > 60) said = '';
        if (w.any) lastDate = said || lastDate;
        var intro = w.any && said ? 'I can’t see the team’s diary, so I can’t say whether “' + said + '” is free, and I’d rather not guess. ' :
          'I can’t see the team’s diary, so I can’t confirm any date, and I’d rather not guess. ';
        return msg(intro + 'What I can do is pass your preferred date, or even just a season, to the team. They’ll check the diary and reply to you personally. Shall I do that?', ['Yes, pass it on', 'Midweek or Friday–Sunday?', 'Ask something else'], { intent: 'date' });
      }
      if (has(/\b(midweek|mid-week|weekday|friday.{0,10}sunday|weekend)\b/, s) && has(/\?|or|cheaper|price|cost/, s)) {
        note('Midweek vs weekend');
        return msg('Midweek weddings (Monday to Thursday) start from £4,800 and suit up to 60 day guests. A full Friday-to-Sunday weekend starts from £9,800 and includes the farmhouse for two nights. Many couples choose midweek or a Twilight Evening to keep the budget friendly.', ['Price guide', 'Arrange a viewing']);
      }
      if (has(/\b(price|prices|pricing|cost|costs|how much|package|packages|tariff|fees?|quote|budget|afford|expensive|cheap)\b/, s)) {
        note('Price guide');
        var lines = PRICES.map(function (p) { return p[0] + ': ' + p[2] + ' (' + p[1] + ')'; }).join('\n');
        return msg('Here’s the price guide for 2027 weddings. These figures are examples for this demo.\n\n' + lines + '\n\nCatering and drinks are priced separately, and the team always sends a written quote for your date. Would you like them to put one together?', ['Yes, request a quote', 'Catering and drinks', 'Where can guests stay?']);
      }
      if (has(/\b(capacity|\d{2,3} (guests|people)|(hold|fit|accommodate) .{0,20}(guests|people)|how many (guests|people)|guest (numbers?|count|list)|seat|seated|max(imum)?|minimum|numbers|big enough|evening guests?|day guests?)\b/, s)) {
        note('Capacity');
        var n = guestNumber(raw);
        var tail = '';
        if (n && n > 140) tail = '\n\nFor ' + n + ' guests we’d be over the evening capacity, so it’s worth speaking to the team about options.';
        else if (n && n > 90) tail = '\n\nFor ' + n + ' guests you’d need to invite some for the evening only, as the barn seats 90 for the wedding breakfast.';
        else if (n) tail = '\n\n' + n + ' guests would fit comfortably.';
        return msg('The Great Barn seats up to 90 for the wedding breakfast and welcomes up to 140 in the evening. Ceremonies can be held in the barn or the orchard, and a Midweek Gathering is arranged for up to 60.' + tail, ['Price guide', 'Arrange a viewing', 'Ask something else']);
      }
      if (has(/\b(cater|caterer|catering|food|menu|meal|dinner|wedding breakfast|bar|drink|drinks|alcohol|corkage|bring our own|byo|vegan|vegetarian|allerg|dietary)\b/, s)) {
        note('Catering and drinks');
        return msg('You choose your caterer: either one of the five on our recommended list, or your own licensed caterer, and there’s a fully equipped kitchen. Our bar team runs the licensed bar, and bar packages are quoted separately. Dietary needs are for your caterer to plan, and the team can share their details.', ['Price guide', 'Where can guests stay?', 'Arrange a viewing']);
      }
      if (has(/\b(accommodation|stay|stays|sleep|sleeps|room|rooms|bed|beds|overnight|hut|huts|farmhouse|hotel|b&b|bnb|guests staying|camp)\b/, s)) {
        note('Accommodation');
        return msg('The farmhouse sleeps 14 in seven bedrooms and is included for two nights with the Weekend Exclusive. Six shepherd’s huts sleep two each and can be added for your guests. There are also B&Bs and pubs within ten minutes’ drive, and the team can share a short list.', ['Price guide', 'Parking and travel', 'Arrange a viewing']);
      }
      if (has(/\b(parking|park|car|cars|taxi|taxis|travel|train|station|directions|how do we get|where are you|location|address|minibus|coach|shuttle|sat ?nav|postcode)\b/, s)) {
        note('Parking and travel');
        return msg('There’s free parking on site for about 70 cars. The nearest mainline station is around 25 minutes away by taxi, and the team can share numbers for local taxi firms. A minibus or shuttle can be arranged through your supplier. The full address and what3words go out with your viewing confirmation.', ['Where can guests stay?', 'Arrange a viewing']);
      }
      if (has(/\b(exclusive|exclusivity|one wedding|other weddings|other couples|private|sole use|whole venue)\b/, s)) {
        note('Exclusive use');
        return msg('Yes. We host one wedding at a time, so the whole estate is yours: the barn, the orchard, the courtyard and (with the Weekend Exclusive) the farmhouse. No other weddings or events run alongside yours.', ['Price guide', 'Arrange a viewing']);
      }
      if (has(/\b(ceremony|licen[cs]ed|licence|marry|married|get married|outdoor|outside|rain|wet weather|orchard|church|registrar|celebrant|blessing)\b/, s)) {
        note('Ceremonies');
        return msg('The barn and the orchard are both licensed for civil ceremonies. If it rains, the ceremony moves into the barn and we plan that version with you in advance, so there’s no last-minute decision. Celebrant-led and blessing ceremonies are welcome, and the village church is about ten minutes away.', ['Price guide', 'Arrange a viewing']);
      }
      if (has(/\b(dog|dogs|pet|pets)\b/, s)) {
        note('Dogs');
        return msg('Well-behaved dogs are welcome at the ceremony and in the grounds, as long as a named person looks after them for the day. Please check with the team about dogs in the farmhouse.', ['Arrange a viewing', 'Ask something else']);
      }
      if (has(/\b(child|children|kids|kid|baby|babies|toddler|family friendly)\b/, s)) {
        note('Children');
        return msg('Children are very welcome. The orchard and courtyard are good for running about, and there’s a quiet room in the farmhouse for little ones who need a rest during the evening.', ['Arrange a viewing', 'Ask something else']);
      }
      if (has(/\b(music|dj|band|noise|curfew|late|finish|midnight|dance|dancing|licence hours|till when|until when)\b/, s)) {
        note('Music and finishing time');
        return msg('Amplified music can play until 11:30pm, the bar closes at midnight and guests leave site by 12:30am. Live bands and DJs are welcome, and the team can talk you through sound limits.', ['Price guide', 'Arrange a viewing']);
      }
      if (has(/\b(accessib|wheelchair|disabled|disability|step[- ]free|mobility|ramp|toilet|loo)\b/, s)) {
        note('Accessibility');
        return msg('The Great Barn, courtyard and accessible toilets are step-free. The orchard path is gravel and grass, so the team can talk you through the best route for any guest who needs it. If you tell them what you need, they’ll plan it with you.', ['Arrange a viewing', 'Ask something else']);
      }
      if (has(/\b(decor|decorate|decoration|styling|flowers|florist|photographer|suppliers?|dress code|setup|set up|set-up|access the night before)\b/, s)) {
        note('Styling and suppliers');
        return msg('You’re free to style the barn your way, and the Weekend Exclusive gives you access from Friday to set up at a relaxed pace. Candles must be in holders and there’s no confetti indoors. The team keeps a list of local florists and photographers who know the barn.', ['Price guide', 'Arrange a viewing']);
      }
      if (has(/\b(viewing|visit|tour|see the (barn|venue|place)|look round|look around|come and see|brochure)\b/, s)) return null;
      return undefined;
    }

    // ---------- enquiry flow ----------
    function askStep() {
      switch (step) {
        case 'names': return msg('Lovely. Whose wedding is it? Please give me both first names.');
        case 'when': return msg('Do you have a date, a month or just a season in mind? “Not sure yet” is fine.', ['Spring 2027', 'Summer 2027', 'Autumn 2027', 'Not sure yet']);
        case 'guests': return msg('Roughly how many guests are you thinking of for the day, and do you expect more in the evening? An approximate number is perfect.', ['Around 40', 'Around 60', 'Around 90', 'Around 120']);
        case 'budget': return msg('Which budget band feels closest for the venue hire? This helps the team suggest the right package, and it isn’t a commitment.', BUDGETS);
        case 'email': return msg('What’s the best email address for the team to reply to?');
        case 'phone': return msg('And a mobile or phone number, in case a call is easier? You can skip this.', ['Email only, please']);
        case 'viewing': return msg('When would you like to see the barn? The team confirms the exact time with you.', VIEWINGS);
        case 'consent': return msg('One last thing. Are you happy for the Thistlewick Barn team to contact you about this enquiry, using the details you’ve given? Please don’t share anything sensitive in this chat.', ['Yes, that’s fine', 'No, I’d rather not']);
        case 'confirm': return summaryMsg();
      }
      return msg('What would you like to know?', MAIN);
    }

    function summaryMsg() {
      var l = lead;
      var text = 'Here’s what I’ll pass to the team. Please check it:\n\n' +
        'Names: ' + l.names + '\n' +
        'Date or season: ' + l.when + '\n' +
        'Guests: ' + l.guests + '\n' +
        'Budget band: ' + l.budget + '\n' +
        'Email: ' + l.email + '\n' +
        'Phone: ' + (l.phone || 'Email only') + '\n' +
        'Viewing: ' + l.viewing + '\n\nShall I send it?';
      return msg(text, ['Send my enquiry', 'Change my names', 'Change my date', 'Change my guest number', 'Change my email']);
    }

    function startEnquiry(prefillWhen) {
      resetLead();
      step = 'names';
      var intro = 'Happy to. I’ll ask a few short questions, then pass everything to the team so they can reply personally. It takes about a minute.';
      if (prefillWhen) { lead.when = prefillWhen; intro = 'Of course. I’ll note “' + prefillWhen + '” and ask a few short questions, then the team will check the diary and reply personally.'; }
      return [msg(intro), askStep()];
    }

    function nextAfter(cur) {
      var order = ['names', 'when', 'guests', 'budget', 'email', 'phone', 'viewing', 'consent', 'confirm'];
      var i = order.indexOf(cur) + 1;
      while (i < order.length - 1 && lead.when && order[i] === 'when' && cur === 'names') i++;
      return order[i];
    }

    function enquiryInput(raw, s) {
      var out = [];
      if (/^(start again|start over|restart|cancel|never ?mind|forget it)$/.test(s)) { resetLead(); return [msg('No problem, I’ve cleared that. What would you like to know?', MAIN)]; }
      switch (step) {
        case 'names': {
          var n = cleanNames(raw);
          if (!n) return [msg('Sorry, I didn’t catch that. Could you type both first names, for example “Hannah and Tom”?')];
          lead.names = n; step = nextAfter('names');
          return [msg('Lovely to meet you, ' + n + '. Congratulations.'), askStep()];
        }
        case 'when': {
          var w = raw.trim();
          if (w.length < 2 || w.length > 80) return [msg('Could you give me a season, a month or a date? “Not sure yet” is fine too.')];
          if (/^not sure/i.test(w)) w = 'Not sure yet';
          lead.when = w; step = nextAfter('when');
          return [askStep()];
        }
        case 'guests': {
          var g = guestNumber(raw);
          if (!g) return [msg('Could you give me a rough number, like 80? Anything from 2 to 400 works.')];
          lead.guests = String(g); step = nextAfter('guests');
          var o = [];
          if (g > 140) o.push(msg('Thank you. Just so you know, ' + g + ' is above our evening capacity of 140, so the team may suggest alternatives. You can still send the enquiry.'));
          else if (g > 90) o.push(msg('Thank you. The barn seats 90 for the wedding breakfast, so the extra guests would join for the evening.'));
          o.push(askStep()); return o;
        }
        case 'budget': {
          var b = null;
          BUDGETS.forEach(function (x) { if (s === x.toLowerCase()) b = x; });
          if (!b) {
            var num = guestNumber(raw.replace(/k\b/gi, '000'));
            if (/not sure|don.?t know|unsure|flexible/.test(s)) b = 'Not sure yet';
            else if (/under|less than|below/.test(s)) b = BUDGETS[0];
            else if (/over|more than|above/.test(s)) b = BUDGETS[3];
            else if (num) b = null;
          }
          if (!b) return [msg('Please choose the band that’s closest, or say “Not sure yet”.', BUDGETS)];
          lead.budget = b; step = nextAfter('budget'); return [askStep()];
        }
        case 'email': {
          var e = validEmail(raw);
          if (!e) return [msg('That email doesn’t look quite right. It should look like name@example.com. Could you check it?')];
          lead.email = e; step = nextAfter('email'); return [askStep()];
        }
        case 'phone': {
          if (/^(email only|email only, please|skip|no phone|none|no thanks|no)\b/.test(s)) { lead.phone = ''; step = nextAfter('phone'); return [askStep()]; }
          var p = validPhone(raw);
          if (!p) return [msg('I couldn’t read that as a UK phone number. Try a mobile like 07700 900123, or choose “Email only, please”.', ['Email only, please'])];
          lead.phone = p; step = nextAfter('phone'); return [askStep()];
        }
        case 'viewing': {
          var v = null;
          VIEWINGS.forEach(function (x) { if (s === x.toLowerCase()) v = x; });
          if (!v) {
            if (/evening/.test(s)) v = 'Weekday evening';
            else if (/(weekday|monday|tuesday|wednesday|thursday|friday|daytime)/.test(s)) v = 'Weekday daytime';
            else if (/saturday/.test(s)) v = 'Saturday morning';
            else if (/sunday/.test(s)) v = 'Sunday';
            else if (/(any|whenever|flexible|doesn.?t matter)/.test(s)) v = 'Any time suits';
          }
          if (!v) return [msg('Which of these suits best? The team will confirm an exact time.', VIEWINGS)];
          lead.viewing = v; step = nextAfter('viewing'); return [askStep()];
        }
        case 'consent': {
          if (/^(yes|yep|yeah|sure|ok|okay|that.?s fine|fine|i agree|agree)/.test(s)) {
            lead.consent = true; step = 'confirm'; return [msg('Thank you.'), askStep()];
          }
          if (/^(no|nope|i.?d rather not|not really)/.test(s)) {
            resetLead();
            return [msg('That’s completely fine, and I haven’t kept anything. If you’d prefer to get in touch directly, you can email ' + VENUE.email + ' or call ' + VENUE.phone + '. I’m still happy to answer questions here.', MAIN)];
          }
          return [msg('Is that all right? I need a yes before I can pass your details on.', ['Yes, that’s fine', 'No, I’d rather not'])];
        }
        case 'confirm': {
          if (/^(send|send my enquiry|yes|yes please|send it|looks good|correct|that.?s right|all good|go ahead)/.test(s)) return finish();
          var map = { 'change my names': 'names', 'change my date': 'when', 'change my guest number': 'guests', 'change my email': 'email', 'change my budget': 'budget' };
          if (map[s]) { step = map[s]; lead.editing = true; return [askStep()]; }
          if (/(change|edit|wrong|fix|correct)/.test(s)) return [msg('Which would you like to change?', ['Change my names', 'Change my date', 'Change my guest number', 'Change my email'])];
          return [msg('Shall I send this to the team?', ['Send my enquiry', 'Change my names', 'Change my date', 'Change my email'])];
        }
      }
      return null;
    }

    function finish() {
      var tt = t(), st = status(tt);
      var l = lead;
      var ref = refNumber();
      var received = DAYNAMES[tt.day] + ' ' + tt.hh + ':' + tt.mm + ' (UK time)';
      var fields = [
        ['Couple', l.names],
        ['Email', l.email],
        ['Phone', l.phone || 'Email only'],
        ['Date or season', l.when],
        ['Guests', l.guests],
        ['Budget band', l.budget],
        ['Viewing preference', l.viewing],
        ['Topics asked about', topics.length ? topics.join(', ') : 'None'],
        ['Consent', 'Agreed to be contacted about this enquiry'],
        ['Date availability', 'Not confirmed. For the team to check.'],
        ['Received', st.open ? 'During office hours' : 'Outside office hours']
      ];
      var handoff = { to: VENUE.email, subject: 'New wedding enquiry: ' + l.names + ', ' + l.when, ref: ref, received: received, fields: fields };
      done = true; step = null;
      var m = msg('Thank you, ' + l.names.split(/ and | & |,/)[0].trim() + '. Your enquiry is with the team (reference ' + ref + '). They’ll check the diary and reply to ' + l.email + ' personally. I haven’t confirmed any date or price, as that’s for them.\n\n' +
        (st.open ? 'They’re in the office now, so you shouldn’t have long to wait.' : st.text + ' Your enquiry will be the first thing they see.'),
        ['Price guide', 'Where can guests stay?', 'Parking and travel'], { handoff: handoff });
      return [m];
    }

    // ---------- main entry ----------
    function send(raw) {
      raw = String(raw || '').trim();
      var s = raw.toLowerCase().replace(/\s+/g, ' ');
      var sp = s.replace(/[?!.]+$/g, '');
      if (!raw) return [];

      if (sp === 'arrange a viewing' || sp === 'yes, request a quote' || sp === 'yes, take my details' || sp === 'yes, pass it on') {
        if (step) return [msg('We’re already part-way through your enquiry.'), askStep()];
        return startEnquiry(sp === 'yes, pass it on' ? lastDate : '');
      }
      if (sp === 'price guide') s = 'price guide';
      if (sp === 'is my date free') s = 'is my date free? available';
      if (sp === 'how many guests') s = 'how many guests capacity';
      if (sp === 'catering and drinks') s = 'catering and drinks';
      if (sp === 'where can guests stay') s = 'accommodation stay';
      if (sp === 'parking and travel') s = 'parking and travel';
      if (sp === 'ask something else' || sp === 'back to questions') {
        if (step) return [askStep()];
        return [msg('Of course. What else can I help with?', MORE)];
      }
      if (sp === 'midweek or friday–sunday' || sp === 'midweek or friday-sunday') s = 'midweek or weekend price?';

      if (step) {
        var looksQ = /\?$|^(how|what|when|where|do you|can you|are you|is there|why|can we|could we)\b/.test(s);
        if (looksQ) {
          var ans = faq(s, raw);
          if (ans) return [ans, msg('Back to your enquiry:'), askStep()];
        }
        var prev = step;
        var res = enquiryInput(raw, s);
        if (res) {
          if (lead.editing && prev !== 'confirm' && step !== prev) { lead.editing = false; step = 'confirm'; return [askStep()]; }
          return res;
        }
      }

      if (done && /^(send|yes)/.test(s)) return [msg('Your enquiry has already gone to the team. Is there anything else I can help with?', MAIN)];

      if (/\b(hi|hello|hey|good (morning|afternoon|evening))\b/.test(s) && s.length < 25) return greeting();

      var a = faq(s, raw);
      if (a === null) return startEnquiry();
      if (a) return [a];

      if (/\b(speak|talk|call|ring|phone) (to|with)? ?(someone|a person|a human|the team|you|somebody)|call me|ring me|real person|human\b/.test(s)) {
        if (step) return [askStep()];
        note('Asked for a person');
        return [msg('Of course. I’ll take your details and the team will contact you personally.')].concat(startEnquiry().slice(1));
      }

      return [msg('I’m not sure I understood that, and I’d rather not guess. I can help with the price guide, capacity, catering, accommodation, parking and ceremonies, or I can ask the team to get in touch.', ['Price guide', 'How many guests?', 'Catering and drinks', 'Arrange a viewing'])];
    }

    resetLead();
    return {
      start: greeting,
      send: send,
      state: function () { return { step: step, lead: JSON.parse(JSON.stringify(lead)), done: done, topics: topics.slice() }; },
      _internals: { validPhone: validPhone, validEmail: validEmail, status: status, londonNow: londonNow, parseWhen: parseWhen, guestNumber: guestNumber, cleanNames: cleanNames }
    };
  }

  return { createBot: createBot, VENUE: VENUE };
});
