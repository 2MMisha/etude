// All static site copy. First-pass draft copy written by the site builder —
// not certified translation. Please have a native speaker review the Hebrew
// and Russian text before publishing, particularly the About and Classes copy.
import type { Lang } from './languages';

export const translations = {
  he: {
    nav: {
      home: 'ראשי',
      about: 'אודות',
      classes: 'שיעורים',
      schedule: 'לוח זמנים',
      instructors: 'צוות ההוראה',
      pricing: 'מחירים והרשמה',
      news: 'חדשות',
      contact: 'צור קשר',
      hallRental: 'השכרת אולם',
      events: 'סדנאות לאירועים',
    },
    common: {
      readMore: 'קראו עוד',
      backToNews: 'חזרה לחדשות',
      whatsapp: 'וואטסאפ',
      call: 'התקשרו',
      email: 'שלחו מייל',
      viewOnMap: 'הצגה במפה',
      allRightsReserved: 'כל הזכויות שמורות',
      draftNotice: 'התוכן באתר זה הוא טיוטה ראשונית וממתין לעדכון תוכן סופי מהלקוח.',
      placeholderImage: 'תמונה זמנית — תוחלף בתוכן אמיתי',
      availableInLangPrefix: 'האתר זמין גם ב-',
      dismiss: 'סגירה',
      privacy: 'מדיניות פרטיות',
      accessibility: 'הצהרת נגישות',
      terms: "תנאי שימוש",
      viewOnGoogleMaps: 'ניווט ב-Google Maps',
      skipToContent: 'דילוג לתוכן',
      photoBy: 'צילום',
      cookieText: 'אנחנו משתמשים בעוגיות של Google Analytics כדי להבין איך משתמשים באתר. אפשר לאשר או לסרב.',
      cookieAccept: 'אישור',
      cookieDecline: 'לא, תודה',
      cookieSettings: 'הגדרות עוגיות',
      menu: 'תפריט',
      closeMenu: 'סגירת התפריט',
      footerNav: 'ניווט',
      footerAbout:
        'בית ספר לריקודי בלרום וריקודים לטיניים בראשון לציון. שיעורים קבוצתיים ופרטיים לילדים, לנוער ולמבוגרים — ממתחילים ועד רקדני תחרויות — באווירה מקצועית וחמה. מוזמנים לתאם שיעור ניסיון ולגלות את הריקוד שמתאים לכם.',
    },
    share: {
      print: 'הדפסה',
      share: 'שיתוף',
      title: 'שיתוף החדשה',
      story: 'סטורי 9:16',
      post: 'פוסט 4:5',
      cardHint: 'תמונה מוכנה לאינסטגרם, לפייסבוק ולוואטסאפ: כותרת, תחילת הכתבה, תמונה וקוד QR לכתבה המלאה.',
      download: 'הורדת התמונה',
      shareImage: 'שיתוף התמונה',
      link: 'שיתוף קישור',
      copyLink: 'העתקת הקישור',
      copied: 'הקישור הועתק',
      more: 'עוד…',
      instagramHint: 'בטלפון: לחצו „שיתוף התמונה” ובחרו אינסטגרם, סטורי או פוסט. במחשב התמונה נשמרת, ואפשר להעלות אותה מהטלפון. הקישור הועתק, הדביקו אותו בסטורי כמדבקת קישור.',
      scanToRead: 'סרקו לקריאת הכתבה המלאה',
      close: 'סגירה',
    },
    pageMore: {
      about: {
        title: "איך נראה שיעור ב-ETUDE",
        paragraphs: [
          "כל שיעור מתחיל בחימום ובחלק קצר של טכניקה, וממשיך לצעדים ולשילובים שרוקדים לצלילי המוזיקה. המורים מסבירים כל צעד לאט, מדגימים אותו עם פרטנר, ואז עוברים בין התלמידים ומתקנים יציבה, אחיזה ותזמון לכל אחד באופן אישי.",
          "מכיוון שהקבוצות מחולקות לפי רמה, מתחילים לא מרגישים אבודים ורקדנים מנוסים ממשיכים להתאתגר. מי שרוצה להתקדם מהר יותר יכול להוסיף שיעורים פרטיים, ומי שאוהב להופיע יכול להתכונן לתחרויות יחד עם המורה שלו.",
        ],
      },
      classes: {
        title: "איך בוחרים את השיעור המתאים",
        paragraphs: [
          "לא בטוחים מאיפה להתחיל? רוב התלמידים החדשים מתחילים בקבוצת מתחילים בריקודי בלרום או בריקודים לטיניים — לא צריך פרטנר ולא צריך ניסיון קודם. אם כבר רקדתם בעבר, נעזור לכם למצוא את הקבוצה שמתאימה לרמה שלכם אחרי שיעור ניסיון קצר.",
          "לשיעור הראשון כדאי להגיע בבגדים נוחים לתנועה ובנעליים עם סוליה חלקה. קבוצות הילדים, קבוצות המבוגרים והשיעורים הפרטיים פועלים לפי אותה שיטה מובנית, כך שקל לעבור בין המסלולים כשהמטרות משתנות. רקדנים שמכוונים לתחרויות יכולים להמשיך לעבודה טכנית מתקדמת ולהכנה לתחרויות.",
        ],
      },
      contact: {
        title: "איך יוצרים איתנו קשר",
        paragraphs: [
          "הדרך המהירה ביותר לקבל תשובה היא הודעת וואטסאפ או שיחת טלפון בשעות הפעילות. אפשר גם לשלוח מייל או למלא את הטופס בעמוד הזה — ספרו לנו מה גיל המשתתף, מה הניסיון שלכם בריקוד ואילו סגנונות מעניינים אתכם, ונציע שיעורים ושעות מתאימים.",
          "נשמח לענות על שאלות על מחירים, הרשמה, שיעורים פרטיים, שיעור ניסיון או שעות הקבוצות לילדים ולמבוגרים. הסטודיו נמצא בראשון לציון; המפה בעמוד מציגה את המיקום המדויק, והקישור פותח ניווט ב-Google Maps.",
          "אם עליתם לא מזמן או שנוח לכם יותר לדבר באנגלית או ברוסית — פשוט כתבו בשפה הנוחה לכם. הצוות שלנו מדבר עברית, אנגלית ורוסית.",
        ],
      },
      instructors: {
        title: "ללמוד עם צוות ההוראה שלנו",
        paragraphs: [
          "המדריכים שלנו מלמדים ריקודי בלרום וריקודים לטיניים לילדים, לנוער ולמבוגרים — ממתחילים לחלוטין ועד רקדני תחרויות. כל אחד מהם מוביל קבוצות ברמות שונות ונותן גם שיעורים פרטיים, כך שאפשר להמשיך עם אותו מורה לאורך כל הדרך.",
          "בכל שיעור המדריך עוקב מקרוב אחרי כל תלמיד, מסביר את הטכניקה שמאחורי כל צעד ומתאים את הקצב לקבוצה. המטרה פשוטה: התקדמות יציבה, טכניקה נכונה והנאה אמיתית מהמוזיקה ומהריקוד.",
          "מעבר לשיעורים הקבועים, המורים מלווים את התלמידים גם בהכנה להופעות, לאירועים ולתחרויות, ומתאימים לכל תלמיד תוכנית אימון אישית לפי היכולות והמטרות שלו.",
          "רוצים לדעת איזה מורה מלמד בקבוצה מסוימת? עיינו בלוח הזמנים השבועי או צרו איתנו קשר, ונשמח להמליץ על השיעור והמדריך המתאימים לכם או לילד שלכם.",
        ],
      },
      schedule: {
        title: "על לוח השיעורים",
        paragraphs: [
          "השיעורים מתקיימים לאורך כל השבוע, בקבוצות לילדים, לנוער ולמבוגרים ברמות מתחילים, ממשיכים ומתקדמים, וגם שיעורים פרטיים בתיאום מראש. צוות הסטודיו מעדכן את לוח הזמנים באופן שוטף, כך שהשעות המוצגות כאן משקפות תמיד את השבוע הנוכחי.",
          "הקבוצות קטנות, כדי שכל תלמיד יקבל תשומת לב אישית. מומלץ ליצור קשר לפני הביקור הראשון כדי לוודא שיש מקום בקבוצה הרצויה ולתאם שיעור ניסיון. כדאי להגיע כעשר דקות לפני השיעור, בבגדים נוחים ובנעליים עם סוליה חלקה, ולהביא מים.",
          "לא מצאתם שעה שמתאימה לכם? אפשר לתאם שיעורים פרטיים בשעות אחרות — שלחו הודעת וואטסאפ או התקשרו, ונמצא יחד זמן שנוח לכם.",
        ],
      },
      news: {
        title: "להישאר מעודכנים",
        paragraphs: [
          "בעמוד הזה מרוכזים העדכונים מהסטודיו: פתיחת קבוצות חדשות לילדים ולמבוגרים, שינויים בלוח השיעורים השבועי, סדנאות, הופעות, תחרויות ושעות פעילות בחגים. פוסטים חדשים מופיעים כאן ברגע שצוות הסטודיו מפרסם אותם.",
          "בין העדכונים תמצאו גם תמונות וסיכומים מאירועים, הופעות ותחרויות שבהם השתתפו תלמידי הסטודיו, וכן הזמנות לסדנאות, לערבי ריקוד ולשיעורים פתוחים לקהל הרחב — לתלמידים, להורים ולחברים.",
          "מחפשים משהו מסוים — למשל מתי נפתחת קבוצת מתחילים חדשה או האם יש שיעורים בחגים? עיינו בעמוד לוח הזמנים או צרו איתנו קשר בטלפון, בוואטסאפ או במייל, ונשמח לעזור.",
          "בכל פוסט תמצאו את התאריך, את הפרטים החשובים ואת הדרך ליצור קשר או להירשם. מומלץ לחזור לעמוד מדי פעם, במיוחד לפני תחילת שנת הלימודים ולפני החגים, כשנפתחות קבוצות חדשות ומשתנות שעות הפעילות.",
          "ETUDE הוא בית ספר לריקודי בלרום וריקודים לטיניים בראשון לציון, עם שיעורים לכל גיל ולכל רמה — משיעור ניסיון ראשון ועד הכנה לתחרויות.",
        ],
      },
    },
    home: {
      // Search-result title (<title>); the on-page H1 stays `title`.
      metaTitle: 'בית ספר לריקודים סלוניים ולטיניים בראשון לציון',
      metaDescription: 'בית ספר לריקודים סלוניים ולטיניים ברוטשילד 49, ראשון לציון. קבוצות לילדים, לנוער ולמבוגרים ושיעורים פרטיים. קבעו שיעור ניסיון בוואטסאפ.',
      heroEyebrow: 'ריקודים סלוניים בראשון לציון',
      heroTitle: 'ללמוד לרקוד, בקצב שלכם',
      heroSubtitle:
        'חוגי ריקודים סלוניים ולטיניים לילדים ולמבוגרים, בקבוצות ובשיעורים פרטיים: מהצעד הראשון ועד לרחבת הריקודים.',
      heroCtaPrimary: 'שיעור ניסיון חינם',
      heroCtaTrial: 'קביעת שיעור ניסיון',
      heroMessageFree: 'שלום! אשמח לקבוע שיעור ניסיון חינם באטיוד',
      heroMessageTrial: 'שלום! אשמח לקבוע שיעור ניסיון באטיוד',
      heroCtaSecondary: 'לוח השיעורים',
      introTitle: 'סטודיו לריקוד באווירה מקצועית ונעימה',
      introBody:
        'אצלנו לומדים ריקודים ספורטיביים לכל הגילאים והרמות: מתחילים לחלוטין ועד רקדנים מתקדמים. כל שיעור בנוי כך שתרגישו התקדמות אמיתית, בליווי צמוד של הצוות.',
      introBody2:
        'אפשר ללמוד לרקוד בכל גיל ובקצב שלכם: בקבוצות לפי רמה — מתחילים, ממשיכים ומתקדמים — או בשיעורים פרטיים המותאמים למטרות האישיות שלכם. ילדים, נוער ומבוגרים מוצאים אצלנו את המסלול המתאים, ומי שרוצה יכול להמשיך גם למסלולי תחרות.',
      introBody3:
        'בשיעורי הסטנדרט לומדים את כל חמשת הריקודים: ואלס אנגלי, טנגו, ואלס וינאי, פוקסטרוט וקוויקסטפ, ובשיעורים הלטיניים — סמבה, צ׳ה-צ׳ה, רומבה, פאסו דובלה וג׳ייב. לצדם מתקיימים שיעורי ספורט ותנועה המשלבים כושר, קואורדינציה ומוזיקליות. הסטודיו נמצא בראשון לציון, ולוח השיעורים המלא מתעדכן באתר באופן שוטף.',
      highlightsTitle: 'למה ETUDE',
      highlights: [
        { title: 'ברמה עולמית', body: 'המורים והתלמידים שלנו מגיעים למקומות גבוהים בדירוג העולמי: מיכאל מוקרושוב וסופיה קמפף — מקום 8 בעולם (נכון ל-1 בספטמבר 2026).' },
        { title: 'מתאים לכל הרמות', body: 'קבוצות מתחילים, ממשיכים ומתקדמים, וגם שיעורים פרטיים בקצב אישי.' },
        { title: 'סגנונות מגוונים', body: 'ריקודי סטנדרט, לטינית וסדנאות תנועה - במקום אחד.' },
        { title: 'ליווי צמוד', body: 'קבוצות קטנות ותשומת לב אישית בכל שיעור.' },
      ],
      newsTitle: 'מה קורה בסטודיו',
      ctaBandTitle: 'מוכנים לצעד הראשון?',
      ctaBandBody: 'השאירו פרטים ונחזור אליכם עם כל המידע על השיעורים המתאימים לכם.',
      ctaBandButton: 'השאירו פרטים',
    },
    about: {
      // Search-result title (<title>); the on-page H1 stays `title`.
      metaTitle: 'אודות בית הספר לריקוד בראשון לציון',
      metaDescription: 'אטיוד הוא בית ספר לריקודים סלוניים ולטיניים בראשון לציון, לכל הגילאים והרמות. שיטת לימוד מובנית, קבוצות קטנות ואווירה חמה.',
      title: 'אודות ETUDE',
      intro: 'אטיוד (ETUDE) הוא בית ספר לריקודים סלוניים בראשון לציון, המלמד ריקודי סטנדרט ולטיניים לכל הגילאים והרמות.',
      body1:
        'הסטודיו הוקם מתוך אמונה שריקוד הוא לא רק ספורט אלא גם דרך להתחבר לגוף ולמוזיקה. אנחנו מאמינים שכל אחד יכול ללמוד לרקוד, צריך רק את המקום הנכון להתחיל בו.',
      body2:
        'הצוות שלנו מלווה תלמידים החל מהצעד הראשון ממש, דרך קבוצות לפי רמה, ועד לשיעורים פרטיים ולמסלולי תחרות למי שמעוניין בכך. השיעורים משלבים טכניקה, מוזיקליות והנאה — באווירה תומכת וללא לחץ.',
      valuesTitle: 'הגישה שלנו',
      values: [
        { title: 'מקצועיות', body: 'שיטת לימוד מובנית שמתקדמת בהדרגה, לפי הרמה האישית.' },
        { title: 'אווירה חמה', body: 'סטודיו שבו נעים לטעות, להתאמן ולהתקדם.' },
        { title: 'לכל גיל', body: 'מקבוצות ילדים ועד מבוגרים — לכל שלב בחיים יש ריקוד מתאים.' },
      ],
    },
    classes: {
      // Search-result title (<title>); the on-page H1 stays `title`.
      metaTitle: 'חוגי ריקוד לילדים ולמבוגרים בראשון לציון',
      metaDescription: 'חוגי ריקודי סטנדרט ולטיניים בראשון לציון: וואלס, טנגו, צ׳ה-צ׳ה, סמבה ורומבה. קבוצות למתחילים, ממשיכים ומתקדמים, לילדים ולמבוגרים.',
      title: 'שיעורים ותוכניות',
      intro: 'חוגי ריקודים סלוניים ולטיניים לילדים ולמבוגרים, בשלושה מסלולים עיקריים ולכל הרמות. ניתן לשלב בין המסלולים בהתאם למטרות האישיות שלכם.',
      categories: [
        {
          title: 'ריקודי סטנדרט',
          body: 'כל חמשת ריקודי הסטנדרט: ואלס אנגלי, טנגו, ואלס וינאי, פוקסטרוט וקוויקסטפ — הבסיס הקלאסי של ריקודי הזוגות, נלמד בהדרגה ובדיוק.',
        },
        {
          title: 'ריקודים לטיניים',
          body: 'כל חמשת הריקודים הלטיניים: סמבה, צ׳ה-צ׳ה, רומבה, פאסו דובלה וג׳ייב — קצב, אנרגיה ותחושת מוזיקה בכל תנועה.',
        },
        {
          title: 'שיעורי ספורט ותנועה',
          body: 'שיעורים המשלבים כושר, קואורדינציה וריקוד — מתאימים לכל הגילאים, גם ללא ניסיון קודם.',
        },
      ],
      levelsTitle: 'רמות לימוד',
      levels: [
        { title: 'מתחילים', body: 'לא נדרש ניסיון קודם — מתחילים מהצעד הראשון ממש.' },
        { title: 'ממשיכים', body: 'לתלמידים שכבר מכירים את היסודות ורוצים להעמיק.' },
        { title: 'מתקדמים', body: 'עבודה טכנית מדויקת, כולל אפשרות למסלולי תחרות.' },
        { title: 'שיעורים פרטיים', body: 'ליווי אישי בקצב שלכם, לכל רמה ומטרה.' },
      ],
      audiencesTitle: 'לילדים ולמבוגרים',
      audiences: [
        { title: 'ילדים ונוער', body: 'קבוצות ילדים לפי רמה: קבוצת קטנים, קבוצת ילדים מתקדמים וקבוצת בוגרים. הילדים לומדים ריקודי סטנדרט ולטיניים, קואורדינציה ועבודה בזוג, ומי שרוצה ממשיך למסלול תחרותי ומופיע במופע סוף השנה.' },
        { title: 'מבוגרים', body: 'קבוצת הובי למבוגרים (18+) למתחילים ולממשיכים, וגם שיעורים פרטיים. לא צריך ניסיון קודם ולא צריך להגיע עם בן או בת זוג.' },
      ],
      faq: {
        title: 'שאלות על השיעורים',
        items: [
          { q: 'צריך ניסיון קודם?', a: 'לא. בקבוצות המתחילים מתחילים מהצעד הראשון, והמורים מתאימים את הקצב לכל תלמיד.' },
          { q: 'צריך להגיע עם בן או בת זוג?', a: 'לא. אפשר להגיע לבד.' },
          { q: 'מה לובשים לשיעור הראשון?', a: 'בגדים נוחים שקל לזוז בהם ונעליים נקיות. נעלי ריקוד מיוחדות אפשר לקנות בהמשך, והמורים ימליצו מה מתאים.' },
          { q: 'אילו ריקודים לומדים?', a: 'את כל חמשת ריקודי הסטנדרט (ואלס אנגלי, טנגו, ואלס וינאי, פוקסטרוט וקוויקסטפ) ואת כל חמשת הריקודים הלטיניים (סמבה, צ׳ה-צ׳ה, רומבה, פאסו דובלה וג׳ייב), וגם שיעורי ספורט ותנועה.' },
          { q: 'יש שיעורים פרטיים?', a: 'כן, לכל רמה ולכל מטרה. כתבו לנו בוואטסאפ ונמצא זמן מתאים.' },
        ],
      },
      cta: 'לפרטים ולהרשמה צרו קשר או עיינו בלוח הזמנים.',
    },
    schedule: {
      // Search-result title (<title>); the on-page H1 stays `title`.
      metaTitle: 'לוח זמנים של חוגי ריקוד בראשון לציון',
      metaDescription: 'לוח הזמנים השבועי של חוגי הריקוד באטיוד, רוטשילד 49 ראשון לציון: ימים, שעות וקבוצות לפי גיל ורמה. הסטודיו פתוח כל יום 08:00–21:00.',
      title: 'לוח זמנים',
      intro: 'השיעורים מתקיימים במהלך כל השבוע. לוח הזמנים המלא מתעדכן מעת לעת — לאישור מקום מומלץ ליצור קשר מראש.',
      placeholderNotice: 'לוח הזמנים המלא ייטען בקרוב. בינתיים, הסטודיו פתוח בכל ימות השבוע, {hours}.',
      columns: { day: 'יום', time: 'שעה', class: 'שיעור', level: 'רמה' },
      weekLabel: 'שבוע',
    },
    instructors: {
      // Search-result title (<title>); the on-page H1 stays `title`.
      metaTitle: 'מורים לריקודים סלוניים ולטיניים',
      metaDescription: 'הכירו את צוות ההוראה של אטיוד: יבגניה גרומוב, רומן מוקרושוב ומיכאל מוקרושוב, מורים לריקודים סלוניים ולטיניים בראשון לציון.',
      title: 'צוות ההוראה',
      intro: 'מדריכים מוסמכים ומנוסים, שמלווים כל תלמיד באופן אישי. המורים והתלמידים שלנו מתחרים ברמה בינלאומית ומגיעים למקומות גבוהים בדירוג העולמי.',
      placeholderNotice: 'פרופילי המדריכים המלאים יעלו בקרוב.',
    },
    pricing: {
      // Search-result title (<title>); the on-page H1 stays `title`.
      metaTitle: 'הרשמה לשיעורי ריקוד ושיעור ניסיון חינם',
      metaDescription: 'איך נרשמים לשיעורי ריקוד באטיוד, ראשון לציון. המחיר נקבע לפי מסלול, תדירות וגיל, ותנאים מיוחדים לעולים חדשים. כתבו לנו לקבלת הצעה.',
      metaDescriptionNoOlim: 'איך נרשמים לשיעורי ריקוד באטיוד, ראשון לציון. המחיר נקבע לפי מסלול, תדירות השיעורים וגיל. כתבו לנו בוואטסאפ ונבנה עבורכם הצעה מותאמת.',
      metaTitleNoTrial: 'הרשמה לשיעורי ריקוד בראשון לציון',
      title: 'מחירים והרשמה',
      intro: 'המחירים משתנים בהתאם למסלול, לתדירות השיעורים ולגיל. נשמח לבנות עבורכם הצעה מותאמת אישית.',
      contactForPricing: 'לקבלת פרטי מחירים ותהליך ההרשמה, צרו איתנו קשר בוואטסאפ, בטלפון או במייל.',
      registrationStepsTitle: 'איך נרשמים',
      registrationSteps: [
        'יוצרים קשר ומספרים לנו קצת על עצמכם ועל מטרותיכם',
        'קובעים שיעור ניסיון או פגישת היכרות',
        'בוחרים את המסלול המתאים ומתחילים לרקוד',
      ],
    },
    news: {
      // Search-result title (<title>); the on-page H1 stays `title`.
      metaTitle: 'חדשות ועדכונים מהסטודיו',
      metaDescription: 'חדשות מבית הספר לריקוד אטיוד בראשון לציון: קבוצות חדשות, אירועים, תחרויות ועדכונים מהסטודיו.',
      title: 'חדשות ועדכונים',
      intro: 'כל מה שקורה בסטודיו — קבוצות חדשות, אירועים ועדכונים.',
      empty: 'אין עדכונים כרגע. חזרו לבקר בקרוב.',
    },
    contact: {
      // Search-result title (<title>); the on-page H1 stays `title`.
      metaTitle: 'צור קשר: רוטשילד 49, ראשון לציון',
      metaDescription: 'צרו קשר עם אטיוד, רוטשילד 49 ראשון לציון: טלפון ווואטסאפ 054-779-8676, מייל או טופס באתר. פתוח כל יום 08:00–21:00.',
      title: 'צור קשר',
      intro: 'נשמח לשמוע מכם ולעזור לכם למצוא את מסלול הריקוד המתאים — בטלפון, בוואטסאפ, במייל או דרך הטופס.',
      formTitle: 'השאירו הודעה',
      formName: 'שם מלא',
      formEmail: 'אימייל (לא חובה)',
      formPhone: 'טלפון',
      formMessage: 'הודעה',
      formSubmit: 'שליחה',
      detailsTitle: 'פרטי התקשרות',
      hoursTitle: 'שעות פעילות',
      mapTitle: 'מיקום הסטודיו',
      consent: {
        before: "אני מאשר/ת שקראתי ואני מסכים/ה ל",
        terms: "תנאי השימוש",
        between: " ול",
        privacy: "מדיניות הפרטיות",
        after: "",
        required: "יש לאשר את תנאי השימוש ומדיניות הפרטיות כדי לשלוח את הטופס.",
      },
    },
    schemaBusinessDescription:
      'ETUDE הוא בית ספר לריקודי סטנדרט ולטיניים בראשון לציון, המציע שיעורים לכל הגילאים והרמות.',
    testimonials: {
      title: 'מה אומרים אצלנו',
      placeholderNotice: 'הציטוטים שלהלן הם דוגמאות זמניות להמחשת העיצוב, ויוחלפו בהמלצות אמיתיות של תלמידים.',
      items: [
        {
          quote: 'הצטרפתי בלי שום ניסיון קודם, והיום אני כבר לא מפספסת שיעור. האווירה תומכת וכיף ללמוד כאן.',
          role: 'תלמידה, קבוצת מתחילים',
        },
        {
          quote: 'הילדים שלי מחכים לשיעור כל שבוע. הצוות סבלני ומקצועי, ורואים התקדמות אמיתית.',
          role: 'הורה לתלמידים בסטודיו',
        },
        {
          quote: 'עברתי לקבוצת המתקדמים אחרי כשנה, וההדרכה הטכנית פה ברמה גבוהה מאוד.',
          role: 'תלמיד, קבוצת מתקדמים',
        },
      ],
    },
    promo: {
      badge: 'מבצע',
      trialTitle: 'שיעור ניסיון קבוצתי ראשון — חינם!',
      trialBody: 'בואו להתנסות ללא שום התחייבות — השיעור הקבוצתי הראשון שלכם אצלנו על חשבון הבית.',
      olimTitle: 'תנאים מיוחדים לעולים חדשים',
      olimBody: 'לעולים חדשים יש אצלנו תנאים מיוחדים למנוי. צרו איתנו קשר ונספר לכם את כל הפרטים.',
    },
    faq: {
      title: 'שאלות נפוצות',
      items: [
        {
          q: 'האם השיעור הראשון בחינם?',
          a: 'כן — השיעור הקבוצתי הראשון שלכם אצלנו הוא ללא עלות וללא כל התחייבות מצדכם.',
        },
        {
          q: 'אני עולה חדש/ה — יש לכם תנאים מיוחדים?',
          a: 'כן, לעולים חדשים יש תנאים מיוחדים למנוי. צרו איתנו קשר בוואטסאפ, בטלפון או במייל ונסביר את כל הפרטים.',
        },
        {
          q: 'אין לי שום ניסיון קודם בריקוד — זה מתאים לי?',
          a: 'בהחלט. קבוצות המתחילים שלנו בנויות בדיוק בשביל זה, ואפשר גם לקבוע שיעור פרטי אם תעדיפו קצב אישי.',
        },
        {
          q: 'מאיזה גיל אפשר להצטרף?',
          a: 'יש לנו קבוצות לכל הגילאים — מילדים ועד מבוגרים, בכל רמות הניסיון.',
        },
        {
          q: 'איך נרשמים או קובעים שיעור ניסיון?',
          a: 'יוצרים איתנו קשר בוואטסאפ, בטלפון או במייל, ואנחנו נקבע יחד את השיעור המתאים לכם.',
        },
      ],
    },
    privacy: {
      title: 'מדיניות פרטיות',
      updatedNote: 'טיוטה ראשונית — מומלץ לבצע בדיקה משפטית לפני פרסום סופי.',
      intro:
        'הפרטיות שלכם חשובה לנו. מסמך זה מסביר אילו מידע אנו אוספים באתר ETUDE, כיצד אנו משתמשים בו, ועם מי הוא עשוי להיות משותף.',
      sections: [
        {
          title: 'מידע שאנו אוספים',
          body: 'כאשר אתם ממלאים את טופס יצירת הקשר, אנו אוספים את השם, כתובת האימייל, מספר הטלפון וההודעה שהזנתם. איננו אוספים מידע זה באופן אוטומטי — רק כאשר אתם בוחרים לשלוח אותו במפורש.',
        },
        {
          title: 'שירותי צד שלישי',
          body: 'טופס יצירת הקשר מופעל באמצעות שירות חיצוני (FormSubmit) השולח את ההודעה ישירות לתיבת המייל שלנו. כשמופעל, ניתוח תנועה באתר מתבצע באמצעות Google Analytics. ווידג\'ט הנגישות באתר (Tabnav) עשוי לטעון סקריפט מצד שלישי לצורך מתן כלי נגישות. לכל אחד מהשירותים הללו מדיניות פרטיות משלו.',
        },
        {
          title: 'עוגיות (Cookies)',
          body: 'האתר משתמש בעוגיות אנליטיקה של Google Analytics רק אם אישרתם זאת בחלון העוגיות, לצורך הבנת השימוש הכללי באתר. אם סירבתם, Google Analytics לא נטען. אפשר לשנות את הבחירה בכל עת בקישור "הגדרות עוגיות" בתחתית האתר.',
        },
        {
          title: 'כיצד אנו משתמשים במידע',
          body: 'אנו משתמשים במידע שאתם שולחים אך ורק כדי להשיב לפנייתכם ולתאם שיעורים או פרטים נוספים. איננו מוכרים או משכירים את פרטיכם לגורמים חיצוניים.',
        },
        {
          title: 'שמירת מידע',
          body: 'הודעות שנשלחות דרך טופס יצירת הקשר נשמרות בתיבת המייל שלנו לצורך מעקב ותקשורת שוטפת, ואינן נשמרות במאגר מידע נפרד.',
        },
        {
          title: 'הזכויות שלכם',
          body: 'ניתן לפנות אלינו בכל עת בבקשה לעיין, לתקן או למחוק מידע אישי שנשלח אלינו דרך האתר.',
        },
        {
          title: 'יצירת קשר',
          body: 'לשאלות בנושא פרטיות, ניתן לפנות אלינו בטלפון, בוואטסאפ או במייל — הפרטים המלאים מופיעים בעמוד "צור קשר".',
        },
      ],
    },
    terms: {
      title: "תנאי שימוש",
      updatedNote: "טיוטה ראשונית — מומלץ לבצע בדיקה משפטית לפני פרסום סופי.",
      intro:
        "תנאים אלה חלים על השימוש באתר ETUDE ועל פניות שנשלחות דרכו. השימוש באתר ושליחת טופס יצירת הקשר מהווים הסכמה לתנאים אלה ולמדיניות הפרטיות.",
      sections: [
        {
          title: "על האתר",
          body: "האתר מופעל על ידי בית הספר לריקוד ETUDE בראשון לציון ונועד להציג מידע על השיעורים, לוח הזמנים, צוות ההוראה ודרכי יצירת הקשר.",
        },
        {
          title: "המידע באתר",
          body: "אנו משתדלים שהמידע באתר יהיה מדויק ועדכני, אך לוח השיעורים, המבצעים, המחירים ופרטים נוספים עשויים להשתנות מעת לעת. המידע המחייב הוא זה שנמסר לכם ישירות על ידי הסטודיו.",
        },
        {
          title: "פניות והרשמה",
          body: "שליחת טופס באתר אינה מהווה הרשמה או שריון מקום. ההרשמה לשיעור, לשיעור ניסיון או לקבוצה מתבצעת רק לאחר אישור מהסטודיו. בעת שליחת הטופס יש למסור פרטים נכונים ומלאים.",
        },
        {
          title: "קניין רוחני",
          body: "כל התכנים באתר — לרבות טקסטים, לוגו, עיצוב ותמונות — שייכים ל-ETUDE או לבעלי הזכויות בהם, ואין להעתיק, להפיץ או לעשות בהם שימוש מסחרי ללא אישור מראש ובכתב.",
        },
        {
          title: "קישורים ושירותים חיצוניים",
          body: "האתר עשוי לכלול קישורים לאתרים ולשירותים של צד שלישי (כגון Google Maps, Instagram ו-WhatsApp). איננו אחראים לתוכן או למדיניות של שירותים אלה.",
        },
        {
          title: "הגבלת אחריות",
          body: "האתר מוצג כפי שהוא (As Is). ETUDE לא תישא באחריות לנזק שייגרם כתוצאה משימוש באתר, מתקלות טכניות או מהסתמכות על מידע שהשתנה.",
        },
        {
          title: "שינויים ודין חל",
          body: "אנו רשאים לעדכן תנאים אלה מעת לעת; הנוסח המחייב הוא זה המפורסם באתר. על תנאים אלה יחולו דיני מדינת ישראל.",
        },
        {
          title: "יצירת קשר",
          body: "לשאלות בנוגע לתנאי השימוש ניתן לפנות אלינו בטלפון, בוואטסאפ או במייל — הפרטים המלאים מופיעים בעמוד \"צור קשר\".",
        },
      ],
    },
    hallRental: {
      metaTitle: 'השכרת אולם לחזרות, סדנאות ואירועים בראשון לציון',
      metaDescription: 'שני אולמות להשכרה ברוטשילד 49, ראשון לציון: 135 מ"ר ו-32 מ"ר, פרקט, הגברה, מיזוג ותאורת במה. לחזרות, ימי הולדת, סדנאות וצילומים, משעה אחת.',
      title: 'השכרת אולם בראשון לציון',
      intro: 'בסטודיו אטיוד ברוטשילד 49, ראשון לציון, יש שני אולמות להשכרה: אולם גדול של 135 מ"ר ואולם קטן של 32 מ"ר. בשניהם רצפת פרקט, מערכת הגברה, מיזוג ותאורת במה. אפשר לשכור אותם לחזרות, ימי הולדת, סדנאות וצילומים, בכל יום בין 08:00 ל-21:00, משעה אחת.',
      hallsTitle: 'שני אולמות',
      halls: [
        { title: 'אולם גדול — 135 מ"ר', body: 'מרחב פתוח לחזרות של להקות וקבוצות, ימי הולדת ומסיבות, סדנאות וסמינרים, וצילומי וידאו שצריכים מקום לתנועה.' },
        { title: 'אולם קטן — 32 מ"ר', body: 'מתאים לאימון אישי או זוגי, שיעורים פרטיים, חזרות של זוג או הרכב קטן, וצילומי סטילס.' },
      ],
      equipmentTitle: 'מה יש באולמות',
      equipment: ['רצפת פרקט', 'מערכת הגברה', 'מיזוג אוויר', 'תאורת במה'],
      usesTitle: 'למה אפשר לשכור',
      uses: [
        { title: 'חזרות ואימונים', body: 'לרקדנים, ללהקות ולזוגות שמתכוננים לתחרות, להופעה או לריקוד החתונה.' },
        { title: 'ימי הולדת ומסיבות', body: 'מקום מרווח לחגוג עם מוזיקה ותאורה. אפשר להוסיף סדנת ריקוד עם אחד המורים שלנו.' },
        { title: 'סדנאות וסמינרים', body: 'לסדנאות תנועה וריקוד, הרצאות ומפגשים קבוצתיים שצריכים רצפה פנויה.' },
        { title: 'צילומי סטילס ווידאו', body: 'קליפים, צילומי ריקוד, תוכן לרשתות ותמונות תדמית.' },
      ],
      bookingTitle: 'שעות והזמנה',
      bookingBody: 'האולמות זמינים להשכרה בכל יום בין 08:00 ל-21:00, משעה אחת ומעלה, לפי השעות הפנויות. המחיר תלוי באולם, במשך הזמן ובשעה. כתבו לנו בוואטסאפ את התאריך, השעה ומה אתם מתכננים, ונחזור אליכם עם הצעה.',
      cta: 'בדיקת זמינות בוואטסאפ',
      whatsappText: 'שלום, אני רוצה לשכור אולם באטיוד',
      faq: {
        title: 'שאלות על השכרת האולם',
        items: [
          { q: 'מה גודל האולמות?', a: 'האולם הגדול 135 מ"ר והאולם הקטן 32 מ"ר.' },
          { q: 'מה יש באולם?', a: 'רצפת פרקט, מערכת הגברה, מיזוג אוויר ותאורת במה.' },
          { q: 'מתי אפשר לשכור ולכמה זמן?', a: 'בכל יום בין 08:00 ל-21:00, משעה אחת ומעלה, לפי הזמינות.' },
          { q: 'אפשר לחגוג יום הולדת באולם?', a: 'כן. אפשר לשכור את האולם למסיבה, ואפשר גם להזמין סדנת ריקוד עם אחד המורים שלנו.' },
          { q: 'כמה זה עולה?', a: 'המחיר תלוי באולם, במשך הזמן ובשעה. כתבו לנו בוואטסאפ ונשלח הצעה.' },
        ],
      },
    },
    events: {
      metaTitle: 'סדנת ריקוד ליום הולדת, מסיבת רווקות וריקוד חתונה',
      metaDescription: 'סדנאות ריקוד באולם שלנו בראשון לציון: ימי הולדת, מסיבות רווקות, גיבוש לחברות וריקוד ראשון לחתונה. ריקודים סלוניים, לטיניים או חברתיים.',
      title: 'סדנאות ריקוד לאירועים וריקוד חתונה',
      intro: 'באטיוד, רוטשילד 49 ראשון לציון, מעבירים סדנאות ריקוד לאירועים: ימי הולדת, מסיבות רווקות, ימי גיבוש לחברות, וזוגות שמכינים ריקוד ראשון לחתונה. הסדנה נמשכת כשעה עד שעה וחצי באולם שלנו, ואחריה אפשר להמשיך לחגוג באולם. בוחרים סגנון: סלוני, לטיני או ריקודים חברתיים.',
      occasionsTitle: 'לאילו אירועים',
      occasions: [
        { title: 'ימי הולדת', body: 'סדנת ריקוד לחוגגים ולאורחים, ואחריה ממשיכים את המסיבה באולם.' },
        { title: 'מסיבות רווקות', body: 'שעה של ריקוד, צחוק ותנועה לכלה ולחברות, עם מורה מקצועי.' },
        { title: 'גיבוש לחברות', body: 'פעילות ריקוד לצוותים: יוצאים מהשגרה, זזים ביחד ונהנים, גם מי שמעולם לא רקד.' },
        { title: 'ריקוד ראשון לחתונה', body: 'נעזור לכם להכין את הריקוד הראשון שלכם לחתונה, בסגנון שמתאים לכם ולמוזיקה שבחרתם.' },
      ],
      stylesTitle: 'סגנונות',
      styles: ['ריקודים סלוניים', 'ריקודים לטיניים', 'ריקודים חברתיים'],
      howTitle: 'איך זה עובד',
      how: [
        'כותבים לנו בוואטסאפ: סוג האירוע, תאריך ומספר משתתפים משוער.',
        'בוחרים יחד סגנון ומוזיקה.',
        'מגיעים לאולם ברוטשילד 49 לסדנה של כשעה עד שעה וחצי עם אחד המורים שלנו.',
        'אחרי הסדנה אפשר להמשיך לחגוג באולם.',
      ],
      hallLink: 'פרטים על האולם',
      cta: 'תיאום סדנה בוואטסאפ',
      whatsappText: 'שלום, אני רוצה לתאם סדנת ריקוד לאירוע',
      faq: {
        title: 'שאלות על סדנאות לאירועים',
        items: [
          { q: 'כמה זמן נמשכת הסדנה?', a: 'כשעה עד שעה וחצי. אחרי הסדנה אפשר להמשיך את האירוע באולם.' },
          { q: 'איפה מתקיימת הסדנה?', a: 'באולם שלנו ברוטשילד 49, ראשון לציון, עם רצפת פרקט, הגברה, מיזוג ותאורת במה.' },
          { q: 'צריך ניסיון בריקוד?', a: 'לא. המורה מתאים את הסדנה לקבוצה, גם אם אף אחד לא רקד לפני כן.' },
          { q: 'אילו סגנונות אפשר לבחור?', a: 'ריקודים סלוניים, לטיניים או ריקודים חברתיים.' },
          { q: 'כמה זה עולה?', a: 'המחיר תלוי בסוג האירוע ובמספר המשתתפים. כתבו לנו בוואטסאפ ונשלח הצעה.' },
        ],
      },
    },
    accessibility: {
      title: 'הצהרת נגישות',
      updatedNote: 'עודכן לאחרונה: אוגוסט 2026',
      intro:
        'צוות ETUDE רואה חשיבות רבה במתן שירות שוויוני ונגיש לכלל הגולשים, לרבות אנשים עם מוגבלות. אנו פועלים להנגשת האתר בהתאם לתקן הישראלי (ת"י 5568) ברמה AA, המבוסס על הנחיות WCAG 2.1 הבינלאומיות.',
      sections: [
        {
          title: 'ווידג\'ט הנגישות',
          body: 'באתר מותקן ווידג\'ט נגישות (Tabnav), המאפשר לגולשים להתאים את תצוגת האתר לצרכיהם: הגדלת טקסט, שינוי ניגודיות צבעים, הדגשת קישורים, ניווט מקלדת, ועוד. ניתן להפעיל את הווידג\'ט באמצעות סמל הנגישות המוצג באתר.',
        },
        {
          title: 'התאמות שבוצעו באתר',
          body: 'האתר בנוי במבנה כותרות היררכי וסמנטי, ניתן לניווט מלא באמצעות המקלדת וכולל קישור "דילוג לתוכן" בראש כל עמוד. לתמונות משמעותיות הוגדר טקסט חלופי, שפת כל עמוד וכיוון הטקסט (מימין לשמאל או משמאל לימין) מוגדרים בקוד, והאתר מותאם לצפייה בטלפונים, בטאבלטים ובמחשבים.',
        },
        {
          title: 'מגבלות ידועות',
          body: 'אנו פועלים באופן שוטף לשיפור נגישות האתר. אם נתקלתם באלמנט שאינו נגיש כראוי, נשמח שתעדכנו אותנו כדי שנוכל לטפל בכך בהקדם.',
        },
        {
          title: 'פניות בנושא נגישות',
          body: 'ניתן לפנות בכל נושא הקשור לנגישות האתר ישירות אל רכז הנגישות מטעם האתר.',
        },
      ],
      coordinatorTitle: 'רכז נגישות',
    },
  },
  en: {
    nav: {
      home: 'Home',
      about: 'About',
      classes: 'Classes',
      schedule: 'Schedule',
      instructors: 'Instructors',
      pricing: 'Pricing & Registration',
      news: 'News',
      contact: 'Contact',
      hallRental: 'Hall Rental',
      events: 'Events',
    },
    common: {
      readMore: 'Read more',
      backToNews: 'Back to news',
      whatsapp: 'WhatsApp',
      call: 'Call',
      email: 'Email',
      viewOnMap: 'View on map',
      allRightsReserved: 'All rights reserved',
      draftNotice: 'The copy on this site is a first-pass draft, pending final content from the client.',
      placeholderImage: 'Placeholder image — to be replaced with real content',
      availableInLangPrefix: 'This site is also available in ',
      dismiss: 'Dismiss',
      privacy: 'Privacy Policy',
      accessibility: 'Accessibility Statement',
      terms: "Terms of Use",
      viewOnGoogleMaps: 'Get directions on Google Maps',
      skipToContent: 'Skip to content',
      photoBy: 'Photo',
      cookieText: 'We use Google Analytics cookies to understand how the site is used. You can accept or decline.',
      cookieAccept: 'Accept',
      cookieDecline: 'Decline',
      cookieSettings: 'Cookie settings',
      menu: 'Menu',
      closeMenu: 'Close menu',
      footerNav: 'Explore',
      footerAbout:
        'A ballroom and Latin dance school in Rishon LeZion. Group and private lessons for children, teens, and adults — from first steps to competition dancing — in a professional, friendly atmosphere. Book a trial class and find the dance that suits you.',
    },
    share: {
      print: 'Print',
      share: 'Share',
      title: 'Share this post',
      story: 'Story 9:16',
      post: 'Post 4:5',
      cardHint: 'A ready image for Instagram, Facebook and WhatsApp: the headline, the start of the post, the photo and a QR code to the full post.',
      download: 'Download image',
      shareImage: 'Share image',
      link: 'Share a link',
      copyLink: 'Copy link',
      copied: 'Link copied',
      more: 'More…',
      instagramHint: 'On a phone: tap “Share image” and pick Instagram, then Story or Feed. On a computer the image is saved, to post from your phone. The link is copied: paste it into a story as a link sticker.',
      scanToRead: 'Scan to read the full post',
      close: 'Close',
    },
    pageMore: {
      about: {
        title: "What a lesson at ETUDE looks like",
        paragraphs: [
          "Every lesson starts with a warm-up and a short technique block, then moves on to figures and combinations danced to music. Teachers explain each step slowly, show it with a partner, and then go around the room to correct posture, frame, and timing for each student individually.",
          "Because groups are organised by level, beginners never feel lost and experienced dancers keep being challenged. Students who want faster progress can add private lessons, and those who enjoy performing can prepare for competitions together with their teacher.",
        ],
      },
      classes: {
        title: "Choosing the right class",
        paragraphs: [
          "Not sure where to start? Most new students begin with a beginner group in ballroom or Latin dance — no partner and no previous experience are needed. If you have danced before, we will help you find the group that matches your level after a short trial class.",
          "For your first lesson, wear comfortable clothes you can move in and shoes with a smooth sole. Children’s groups, adult groups, and private lessons all follow the same structured method, so it is easy to move between tracks as your goals change. Competition-minded dancers can continue to advanced technical work and competition preparation.",
        ],
      },
      contact: {
        title: "How to reach us",
        paragraphs: [
          "The quickest way to get an answer is a WhatsApp message or a phone call during opening hours. You can also send an email or fill in the form on this page — tell us your age group, your dance experience, and which styles interest you, and we will suggest suitable classes and times.",
          "Questions about prices, registration, private lessons, a trial class, or group times for children and adults are all welcome. The studio is located in Rishon LeZion; the map on this page shows the exact location and the link opens directions in Google Maps.",
          "If you are new to Israel or prefer to talk in English or Russian, just write in the language that is most comfortable for you — our team speaks Hebrew, English, and Russian.",
        ],
      },
      instructors: {
        title: "Learning with our teaching team",
        paragraphs: [
          "Our instructors teach ballroom and Latin dance to children, teenagers, and adults, from complete beginners to competition dancers. Each of them leads groups at different levels and also gives private lessons, so you can keep the same teacher as you progress.",
          "In every class the instructor watches each student closely, explains the technique behind every step, and adapts the pace to the group. The aim is simple: steady progress, good technique, and real enjoyment of the music and the dance.",
          "Want to know which teacher leads a particular group? Check the weekly schedule or contact us, and we will be happy to recommend the right class and instructor for you or your child.",
        ],
      },
      schedule: {
        title: "About the class schedule",
        paragraphs: [
          "Classes take place throughout the week, with groups for children, teenagers, and adults at beginner, intermediate, and advanced levels, plus private lessons by appointment. The timetable is updated regularly by the studio team, so the times shown here always reflect the current week.",
          "Groups are kept small so that every student gets personal attention. We recommend contacting us before your first visit to confirm there is a place in the group you want and to agree on a trial class. Arrive about ten minutes early, wear comfortable clothes and shoes with a smooth sole, and bring water.",
          "Can’t find a time that suits you? Private lessons can be arranged at other hours — send us a WhatsApp message or call, and we will find a slot that works for you.",
        ],
      },
      news: {
        title: "Stay up to date",
        paragraphs: [
          "This page collects announcements from the studio: new groups opening for children and adults, changes to the weekly schedule, workshops, performances, competitions, and holiday hours. New posts appear here as soon as they are published by the studio team.",
          "Looking for something specific, such as when a new beginner group starts or whether classes run during the holidays? Check the schedule page or contact us directly by phone, WhatsApp, or email, and we will be happy to help.",
          "Each post includes the date, the key details, and how to get in touch or sign up. It is worth checking back from time to time, especially before the start of the school year and before holidays, when new groups open and opening hours change.",
          "ETUDE is a ballroom and Latin dance school in Rishon LeZion with classes for every age and level — from a first trial lesson to competition preparation.",
        ],
      },
    },
    home: {
      // Search-result title (<title>); the on-page H1 stays `title`.
      metaTitle: 'Ballroom & Latin Dance School in Rishon LeZion',
      metaDescription: 'Ballroom and Latin dance school at Rothschild 49, Rishon LeZion. Groups for kids, teens and adults, plus private lessons. Book a trial class on WhatsApp.',
      heroEyebrow: 'Ballroom & Latin Dance in Rishon LeZion',
      heroTitle: 'Learn to dance, at your own pace',
      heroSubtitle:
        'Group and private lessons in ballroom and Latin dance, for every age and level: from your first step to the dance floor.',
      heroCtaPrimary: 'Book a free trial class',
      heroCtaTrial: 'Book a trial class',
      heroMessageFree: "Hello! I'd like to book a free trial class at ETUDE",
      heroMessageTrial: "Hello! I'd like to book a trial class at ETUDE",
      heroCtaSecondary: 'View the schedule',
      introTitle: 'A dance studio built on patience and progress',
      introBody:
        'We teach Ballroom and Latin dances for every age and level: complete beginners through advanced dancers. Every class is structured so you feel real progress, with close guidance from our team throughout.',
      introBody2:
        'Anyone can learn to dance at their own pace: in level-based groups — beginner, intermediate, and advanced — or in private lessons built around your own goals. Children, teens, and adults all find the right track here, and those who want to can go on to competition training.',
      introBody3:
        'Ballroom classes cover all five standard dances: slow waltz, tango, Viennese waltz, slow foxtrot and quickstep; Latin classes cover samba, cha-cha, rumba, paso doble and jive. Alongside them, sport and movement classes combine fitness, coordination, and musicality. The studio is in Rishon LeZion, and the full class schedule is kept up to date on this site.',
      highlightsTitle: 'Why ETUDE',
      highlights: [
        { title: 'World-class level', body: 'Our teachers and students reach top places in the world rankings: Michael Mokrushov and Sofia Kempf are #8 in the world (as of 1 September 2026).' },
        { title: 'Every level welcome', body: 'Beginner, intermediate, and advanced groups, and private lessons at your own pace.' },
        { title: 'A range of styles', body: 'Ballroom, Latin, and movement workshops - all under one roof.' },
        { title: 'Close guidance', body: 'Small groups and personal attention in every class.' },
      ],
      newsTitle: 'What\u2019s happening at the studio',
      ctaBandTitle: 'Ready for your first step?',
      ctaBandBody: 'Leave your details and we\u2019ll get back to you with everything you need to know.',
      ctaBandButton: 'Leave your details',
    },
    about: {
      // Search-result title (<title>); the on-page H1 stays `title`.
      metaTitle: 'About Our Dance School in Rishon LeZion',
      metaDescription: 'ETUDE is a ballroom and Latin dance school in Rishon LeZion for every age and level, with a structured teaching method, small groups and a warm atmosphere.',
      title: 'About ETUDE',
      intro: 'ETUDE is a dance school in Rishon LeZion, teaching ballroom and Latin dance to every age and level.',
      body1:
        'The studio was founded on the belief that dance is more than a sport, it’s a way to connect with your body and music. We believe anyone can learn to dance, all it takes is the right place to start.',
      body2:
        'Our team guides students from their very first step, through level-based groups, all the way to private lessons and competition tracks for those interested. Classes combine technique, musicality, and enjoyment — in a supportive, pressure-free atmosphere.',
      valuesTitle: 'Our approach',
      values: [
        { title: 'Professional method', body: 'A structured curriculum that progresses gradually, matched to each student\u2019s level.' },
        { title: 'Warm atmosphere', body: 'A studio where it\u2019s comfortable to make mistakes, practice, and improve.' },
        { title: 'Every age', body: 'From children\u2019s groups to adults — there\u2019s a dance for every stage of life.' },
      ],
    },
    classes: {
      // Search-result title (<title>); the on-page H1 stays `title`.
      metaTitle: 'Dance Classes for Kids & Adults in Rishon LeZion',
      metaDescription: 'Ballroom and Latin dance classes in Rishon LeZion: waltz, tango, cha-cha, samba, rumba. Groups for beginners to advanced dancers, kids and adults.',
      title: 'Classes & Programs',
      intro: 'Ballroom and Latin dance classes for kids and adults, in three main tracks for every level. Mix and match according to your own goals.',
      categories: [
        {
          title: 'Ballroom dances',
          body: 'All five standard dances: slow waltz, tango, Viennese waltz, slow foxtrot and quickstep — the classic foundation of partner dancing, taught gradually and precisely.',
        },
        {
          title: 'Latin dances',
          body: 'All five Latin dances: samba, cha-cha, rumba, paso doble and jive — rhythm, energy, and musicality in every move.',
        },
        {
          title: 'Sport & movement lessons',
          body: 'Classes combining fitness, coordination, and dance — suitable for every age, no prior experience needed.',
        },
      ],
      levelsTitle: 'Skill levels',
      levels: [
        { title: 'Beginners', body: 'No prior experience needed — we start from the very first step.' },
        { title: 'Intermediate', body: 'For students who already know the basics and want to go deeper.' },
        { title: 'Advanced', body: 'Precise technical work, including an optional competition track.' },
        { title: 'Private lessons', body: 'One-on-one guidance at your own pace, for any level or goal.' },
      ],
      audiencesTitle: 'For kids and adults',
      audiences: [
        { title: 'Children & teens', body: 'Children\'s groups by level: a junior group, an advanced children\'s group and a youth group. Kids learn ballroom and Latin, coordination and partnering, and those who want to can move on to the competition track and dance in the year-end recital.' },
        { title: 'Adults', body: 'An adult hobby group (18+) for beginners and improvers, plus private lessons. No experience needed, and no partner needed.' },
      ],
      faq: {
        title: 'Questions about classes',
        items: [
          { q: 'Do I need dance experience?', a: 'No. Beginner groups start from the very first step, and teachers adjust the pace to each student.' },
          { q: 'Do I need to bring a partner?', a: 'No. You can come on your own.' },
          { q: 'What should I wear to the first class?', a: 'Comfortable clothes you can move in and clean shoes. Proper dance shoes can come later; the teachers will advise what suits you.' },
          { q: 'Which dances do you teach?', a: 'All five standard dances (slow waltz, tango, Viennese waltz, slow foxtrot and quickstep), all five Latin dances (samba, cha-cha, rumba, paso doble and jive), and sport & movement classes.' },
          { q: 'Do you offer private lessons?', a: 'Yes, for every level and goal. Message us on WhatsApp and we will find a time that works.' },
        ],
      },
      cta: 'Contact us or check the schedule for details and registration.',
    },
    schedule: {
      // Search-result title (<title>); the on-page H1 stays `title`.
      metaTitle: 'Dance Class Schedule in Rishon LeZion',
      metaDescription: 'Weekly schedule of dance classes at ETUDE, Rothschild 49, Rishon LeZion: days, times and groups by age and level. The studio is open daily 08:00–21:00.',
      title: 'Schedule',
      intro: 'Classes run throughout the week. The full timetable is updated periodically — contact us in advance to confirm a spot.',
      placeholderNotice: 'The full schedule will be added soon. In the meantime, the studio is open every day, {hours}.',
      columns: { day: 'Day', time: 'Time', class: 'Class', level: 'Level' },
      weekLabel: 'Week of',
    },
    instructors: {
      // Search-result title (<title>); the on-page H1 stays `title`.
      metaTitle: 'Ballroom & Latin Dance Teachers',
      metaDescription: 'Meet the ETUDE teaching team: Evgenia Gromova, Roman Mokrushov and Michael Mokrushov, ballroom and Latin dance teachers in Rishon LeZion.',
      title: 'Instructors',
      intro: 'Certified, experienced instructors who guide every student personally. Our teachers and students compete internationally and reach top places in the world rankings.',
      placeholderNotice: 'Full instructor profiles are coming soon.',
    },
    pricing: {
      // Search-result title (<title>); the on-page H1 stays `title`.
      metaTitle: 'Dance Class Registration & Free Trial Class',
      metaDescription: 'How to sign up for dance classes at ETUDE, Rishon LeZion. Price depends on track, frequency and age, with special terms for new immigrants. Message us.',
      metaDescriptionNoOlim: 'How to sign up for dance classes at ETUDE, Rishon LeZion. Price depends on track, class frequency and age. Message us on WhatsApp for a plan that fits you.',
      metaTitleNoTrial: 'Dance Class Registration in Rishon LeZion',
      title: 'Pricing & Registration',
      intro: 'Pricing varies by track, class frequency, and age. We\u2019re happy to put together a plan tailored to you.',
      contactForPricing: 'For pricing details and the registration process, contact us by WhatsApp, phone or email.',
      registrationStepsTitle: 'How to register',
      registrationSteps: [
        'Get in touch and tell us a bit about yourself and your goals',
        'Book a trial class or an introductory meeting',
        'Choose the right track and start dancing',
      ],
    },
    news: {
      // Search-result title (<title>); the on-page H1 stays `title`.
      metaTitle: 'Dance School News & Updates',
      metaDescription: 'News from ETUDE dance school in Rishon LeZion: new groups, events, competitions and studio updates.',
      title: 'News & Updates',
      intro: 'Everything happening at the studio — new groups, events, and updates.',
      empty: 'No updates right now. Check back soon.',
    },
    contact: {
      // Search-result title (<title>); the on-page H1 stays `title`.
      metaTitle: 'Contact: Rothschild 49, Rishon LeZion',
      metaDescription: 'Contact ETUDE dance school, Rothschild 49, Rishon LeZion: phone and WhatsApp 054-779-8676, email or the form on this page. Open daily 08:00–21:00.',
      title: 'Contact',
      intro: 'We\u2019d love to hear from you and help you find the right track.',
      formTitle: 'Send us a message',
      formName: 'Full name',
      formEmail: 'Email (optional)',
      formPhone: 'Phone',
      formMessage: 'Message',
      formSubmit: 'Send',
      detailsTitle: 'Contact details',
      hoursTitle: 'Opening hours',
      mapTitle: 'Studio location',
      consent: {
        before: "I have read and agree to the ",
        terms: "Terms of Use",
        between: " and the ",
        privacy: "Privacy Policy",
        after: "",
        required: "Please accept the Terms of Use and Privacy Policy to send the form.",
      },
    },
    schemaBusinessDescription:
      'ETUDE is a ballroom and Latin dance school in Rishon LeZion, offering classes for every age and level.',
    testimonials: {
      title: 'What people say',
      placeholderNotice: 'The quotes below are temporary placeholders to show the design — real student testimonials will replace them.',
      items: [
        {
          quote: 'I joined with zero prior experience, and now I never miss a class. The atmosphere is supportive and genuinely fun to learn in.',
          role: 'Student, beginner group',
        },
        {
          quote: 'My kids look forward to class every week. The team is patient and professional, and we see real progress.',
          role: 'Parent of studio students',
        },
        {
          quote: 'I moved up to the advanced group after about a year, and the technical coaching here is excellent.',
          role: 'Student, advanced group',
        },
      ],
    },
    promo: {
      badge: 'Special offer',
      trialTitle: 'Your first group trial class is free',
      trialBody: 'Come try it with no commitment — your first group class with us is on the house.',
      olimTitle: 'Special terms for new immigrants (Olim)',
      olimBody: 'New immigrants (Olim) get special subscription terms. Get in touch and we\u2019ll walk you through the details.',
    },
    faq: {
      title: 'Frequently asked questions',
      items: [
        {
          q: 'Is the first class really free?',
          a: 'Yes — your first group class with us is completely free, with no commitment on your part.',
        },
        {
          q: "I'm a new immigrant (Oleh/Olah) — are there special terms for me?",
          a: "Yes, new immigrants get special subscription terms. Contact us by WhatsApp, phone or email and we'll explain the details.",
        },
        {
          q: "I have zero dance experience — is this for me?",
          a: 'Absolutely. Our beginner groups are built exactly for that, and you can also book a private lesson if you prefer a one-on-one pace.',
        },
        {
          q: 'What ages can join?',
          a: 'We have groups for every age, from children to adults, at every experience level.',
        },
        {
          q: 'How do I register or book a trial class?',
          a: "Contact us by WhatsApp, phone or email, and we'll set up the right class together.",
        },
      ],
    },
    privacy: {
      title: 'Privacy Policy',
      updatedNote: 'First-pass draft — recommended to have this reviewed by counsel before final publication.',
      intro:
        'Your privacy matters to us. This page explains what information the ETUDE website collects, how we use it, and who it may be shared with.',
      sections: [
        {
          title: 'Information we collect',
          body: "When you fill out the contact form, we collect the name, email address, phone number, and message you provide. We don't collect this information automatically — only when you choose to submit it.",
        },
        {
          title: 'Third-party services',
          body: "The contact form is powered by an external service (FormSubmit) that delivers your message directly to our email inbox. When enabled, site traffic is analyzed using Google Analytics. The site's accessibility widget (Tabnav) may load a third-party script to provide accessibility tools. Each of these services has its own privacy policy.",
        },
        {
          title: 'Cookies',
          body: 'The site uses Google Analytics cookies only if you accept them in the cookie banner, to understand general site usage. If you decline, Google Analytics does not load. You can change your choice at any time with the "Cookie settings" link at the bottom of the site.',
        },
        {
          title: 'How we use your information',
          body: "We use the information you submit solely to respond to your inquiry and arrange classes or further details. We don't sell or rent your details to third parties.",
        },
        {
          title: 'Data retention',
          body: 'Messages sent through the contact form are kept in our email inbox for ongoing follow-up and communication, and are not stored in a separate database.',
        },
        {
          title: 'Your rights',
          body: 'You may contact us at any time to review, correct, or request deletion of personal information you\u2019ve submitted through this site.',
        },
        {
          title: 'Contact us',
          body: 'For privacy-related questions, reach us by phone, WhatsApp, or email — full details are on the Contact page.',
        },
      ],
    },
    terms: {
      title: "Terms of Use",
      updatedNote: "First-pass draft — recommended to have this reviewed by counsel before final publication.",
      intro:
        "These terms apply to the use of the ETUDE website and to messages sent through it. Using the site and sending the contact form means you agree to these terms and to our Privacy Policy.",
      sections: [
        {
          title: "About this site",
          body: "The site is operated by ETUDE Dance School in Rishon LeZion and provides information about our classes, schedule, teaching team, and how to contact us.",
        },
        {
          title: "Information on the site",
          body: "We try to keep the information accurate and up to date, but the class schedule, promotions, prices, and other details may change from time to time. The binding information is what the studio confirms to you directly.",
        },
        {
          title: "Enquiries and registration",
          body: "Sending a form on the site is not a registration or a reserved place. Registration for a class, trial class, or group is complete only once the studio confirms it. Please provide accurate and complete details when you send the form.",
        },
        {
          title: "Intellectual property",
          body: "All content on the site — including text, logo, design, and images — belongs to ETUDE or to its respective rights holders, and may not be copied, distributed, or used commercially without prior written permission.",
        },
        {
          title: "External links and services",
          body: "The site may link to third-party sites and services (such as Google Maps, Instagram, and WhatsApp). We are not responsible for their content or policies.",
        },
        {
          title: "Limitation of liability",
          body: "The site is provided \"as is\". ETUDE is not liable for any damage resulting from use of the site, technical faults, or reliance on information that has since changed.",
        },
        {
          title: "Changes and governing law",
          body: "We may update these terms from time to time; the version published on the site applies. These terms are governed by the laws of the State of Israel.",
        },
        {
          title: "Contact",
          body: "For questions about these terms, reach us by phone, WhatsApp, or email — full details are on the Contact page.",
        },
      ],
    },
    hallRental: {
      metaTitle: 'Hall Rental for Rehearsals & Events in Rishon LeZion',
      metaDescription: 'Two halls for rent at Rothschild 49, Rishon LeZion: 135 m² and 32 m², parquet, sound system, AC and stage lighting. For rehearsals, parties, workshops and shoots.',
      title: 'Dance Hall Rental in Rishon LeZion',
      intro: 'The ETUDE studio at Rothschild 49, Rishon LeZion has two halls for rent: a large 135 m² hall and a small 32 m² hall. Both have parquet floors, a sound system, air conditioning and stage lighting. Rent them for rehearsals, birthdays, workshops and photo or video shoots, every day 08:00–21:00, from one hour.',
      hallsTitle: 'Two halls',
      halls: [
        { title: 'Large hall — 135 m²', body: 'Open space for group and company rehearsals, birthdays and parties, workshops and seminars, and video shoots that need room to move.' },
        { title: 'Small hall — 32 m²', body: 'Suits solo or couple practice, private lessons, rehearsals for a pair or a small group, and photo shoots.' },
      ],
      equipmentTitle: 'What\'s in the halls',
      equipment: ['Parquet floor', 'Sound system', 'Air conditioning', 'Stage lighting'],
      usesTitle: 'What you can rent it for',
      uses: [
        { title: 'Rehearsals and practice', body: 'For dancers, companies and couples preparing for a competition, a show or their wedding dance.' },
        { title: 'Birthdays and parties', body: 'A spacious place to celebrate with music and lights. Add a dance master class with one of our teachers.' },
        { title: 'Workshops and seminars', body: 'For movement and dance workshops, talks and group meetings that need open floor space.' },
        { title: 'Photo and video shoots', body: 'Music videos, dance shoots, social media content and portraits.' },
      ],
      bookingTitle: 'Hours and booking',
      bookingBody: 'The halls can be rented every day from 08:00 to 21:00, for one hour or more, depending on availability. The price depends on the hall, the length of the booking and the time of day. Message us on WhatsApp with the date, time and what you are planning, and we will get back to you with an offer.',
      cta: 'Check availability on WhatsApp',
      whatsappText: 'Hello, I would like to rent a hall at ETUDE',
      faq: {
        title: 'Hall rental questions',
        items: [
          { q: 'How big are the halls?', a: 'The large hall is 135 m² and the small hall is 32 m².' },
          { q: 'What\'s in the hall?', a: 'A parquet floor, a sound system, air conditioning and stage lighting.' },
          { q: 'When can I rent, and for how long?', a: 'Every day from 08:00 to 21:00, for one hour or more, depending on availability.' },
          { q: 'Can I hold a birthday party in the hall?', a: 'Yes. You can rent the hall for a party, and you can also book a dance master class with one of our teachers.' },
          { q: 'How much does it cost?', a: 'The price depends on the hall, the length of the booking and the time. Message us on WhatsApp and we will send an offer.' },
        ],
      },
    },
    events: {
      metaTitle: 'Party & Wedding Dance Classes in Rishon LeZion',
      metaDescription: 'Dance master classes in our Rishon LeZion hall: birthdays, bachelorette parties, team building and wedding first dances. Ballroom, Latin or social dance.',
      title: 'Dance Master Classes for Parties & Weddings',
      intro: 'At ETUDE, Rothschild 49, Rishon LeZion, we run dance master classes for celebrations: birthdays, bachelorette parties, corporate team building, and couples preparing their wedding first dance. The class lasts about an hour to an hour and a half in our hall, and you can keep celebrating there afterwards. Choose ballroom, Latin or social dance.',
      occasionsTitle: 'Occasions',
      occasions: [
        { title: 'Birthdays', body: 'A dance class for the birthday person and guests, then the party carries on in the hall.' },
        { title: 'Bachelorette parties', body: 'An hour of dancing, laughter and movement for the bride and her friends, with a professional teacher.' },
        { title: 'Team building', body: 'A dance activity for teams: step out of the routine and move together, even if no one has danced before.' },
        { title: 'Wedding first dance', body: 'We help you prepare your wedding first dance in a style that suits you and your chosen music.' },
      ],
      stylesTitle: 'Styles',
      styles: ['Ballroom', 'Latin', 'Social dance'],
      howTitle: 'How it works',
      how: [
        'Message us on WhatsApp with the occasion, date and rough number of guests.',
        'Choose the style and music together.',
        'Come to our hall at Rothschild 49 for a class of about an hour to an hour and a half with one of our teachers.',
        'After the class, keep celebrating in the hall.',
      ],
      hallLink: 'About the hall',
      cta: 'Plan a class on WhatsApp',
      whatsappText: 'Hello, I would like to book a dance class for an event',
      faq: {
        title: 'Event class questions',
        items: [
          { q: 'How long is the class?', a: 'About an hour to an hour and a half. Afterwards you can continue the party in the hall.' },
          { q: 'Where does it take place?', a: 'In our hall at Rothschild 49, Rishon LeZion, with a parquet floor, sound system, air conditioning and stage lighting.' },
          { q: 'Do we need dance experience?', a: 'No. The teacher adapts the class to the group, even if no one has danced before.' },
          { q: 'Which styles can we choose?', a: 'Ballroom, Latin or social dance.' },
          { q: 'How much does it cost?', a: 'The price depends on the occasion and the number of guests. Message us on WhatsApp and we will send an offer.' },
        ],
      },
    },
    accessibility: {
      title: 'Accessibility Statement',
      updatedNote: 'Last updated: August 2026',
      intro:
        'The ETUDE team is committed to providing an equal and accessible experience for all visitors, including people with disabilities. We work to make this site accessible in line with the Israeli Standard (IS 5568) at level AA, based on the international WCAG 2.1 guidelines.',
      sections: [
        {
          title: 'Accessibility widget',
          body: "This site includes an accessibility widget (Tabnav) that lets visitors adjust the site to their needs: enlarging text, changing color contrast, highlighting links, keyboard navigation, and more. Open it via the accessibility icon shown on the site.",
        },
        {
          title: 'What we have done on this site',
          body: 'The site uses a semantic, hierarchical heading structure, can be navigated fully by keyboard, and has a "Skip to content" link at the top of every page. Meaningful images have text alternatives, each page declares its language and text direction (right-to-left or left-to-right) in the code, and the layout adapts to phones, tablets, and desktop screens.',
        },
        {
          title: 'Known limitations',
          body: "We're continuously working to improve the site's accessibility. If you come across an element that isn't properly accessible, we'd appreciate you letting us know so we can address it promptly.",
        },
        {
          title: 'Accessibility inquiries',
          body: "For any accessibility-related matter on this site, you're welcome to contact the site's accessibility coordinator directly.",
        },
      ],
      coordinatorTitle: 'Accessibility Coordinator',
    },
  },
  ru: {
    nav: {
      home: 'Главная',
      about: 'О школе',
      classes: 'Занятия',
      schedule: 'Расписание',
      instructors: 'Преподаватели',
      pricing: 'Цены и запись',
      news: 'Новости',
      contact: 'Контакты',
      hallRental: 'Аренда зала',
      events: 'Праздники',
    },
    common: {
      readMore: 'Читать далее',
      backToNews: 'Назад к новостям',
      whatsapp: 'WhatsApp',
      call: 'Позвонить',
      email: 'Написать',
      viewOnMap: 'Показать на карте',
      allRightsReserved: 'Все права защищены',
      draftNotice: 'Текст на сайте — черновой вариант и ожидает финального контента от клиента.',
      placeholderImage: 'Временное изображение — будет заменено на реальный контент',
      availableInLangPrefix: 'Этот сайт также доступен на ',
      dismiss: 'Закрыть',
      privacy: 'Политика конфиденциальности',
      accessibility: 'Заявление о доступности',
      terms: "Условия использования",
      viewOnGoogleMaps: 'Маршрут на Google Maps',
      skipToContent: 'Перейти к содержанию',
      photoBy: 'Фото',
      cookieText: 'Мы используем cookies Google Analytics, чтобы понимать, как посетители пользуются сайтом. Вы можете согласиться или отказаться.',
      cookieAccept: 'Принять',
      cookieDecline: 'Отказаться',
      cookieSettings: 'Настройки cookies',
      menu: 'Меню',
      closeMenu: 'Закрыть меню',
      footerNav: 'Разделы',
      footerAbout:
        'Школа бальных и латиноамериканских танцев в Ришон-ле-Ционе. Групповые и индивидуальные занятия для детей, подростков и взрослых — от первых шагов до спортивных танцев — в профессиональной и дружеской атмосфере. Запишитесь на пробное занятие и найдите свой танец.',
    },
    share: {
      print: 'Распечатать',
      share: 'Поделиться',
      title: 'Поделиться новостью',
      story: 'Сторис 9:16',
      post: 'Пост 4:5',
      cardHint: 'Готовая картинка для Instagram, Facebook и WhatsApp: заголовок, начало новости, фото и QR-код на полный текст.',
      download: 'Скачать картинку',
      shareImage: 'Поделиться картинкой',
      link: 'Поделиться ссылкой',
      copyLink: 'Скопировать ссылку',
      copied: 'Ссылка скопирована',
      more: 'Ещё…',
      instagramHint: 'На телефоне: «Поделиться картинкой» → Instagram → История или Лента. На компьютере картинка сохранится, выложите её с телефона. Ссылка уже скопирована: вставьте её в сторис стикером «Ссылка».',
      scanToRead: 'Отсканируйте, чтобы прочитать новость',
      close: 'Закрыть',
    },
    pageMore: {
      about: {
        title: "Как проходит занятие в ETUDE",
        paragraphs: [
          "Каждое занятие начинается с разминки и короткого блока техники, а затем переходит к фигурам и связкам под музыку. Преподаватели медленно объясняют каждый шаг, показывают его в паре, а потом подходят к каждому ученику и индивидуально поправляют осанку, рамку и попадание в музыку.",
          "Группы разделены по уровню, поэтому новички не теряются, а опытные танцоры всегда получают новую задачу. Те, кто хочет прогрессировать быстрее, могут добавить индивидуальные уроки, а любители выступать — готовиться к соревнованиям вместе со своим педагогом.",
        ],
      },
      classes: {
        title: "Как выбрать подходящее занятие",
        paragraphs: [
          "Не знаете, с чего начать? Большинство новых учеников начинают с группы для начинающих по бальным или латиноамериканским танцам — партнёр и опыт не нужны. Если вы уже танцевали, после короткого пробного занятия мы поможем подобрать группу вашего уровня.",
          "На первое занятие приходите в удобной одежде и обуви с гладкой подошвой. Детские и взрослые группы, а также индивидуальные уроки строятся по одной методике, поэтому между направлениями легко переходить, когда меняются цели. Танцоры, нацеленные на соревнования, могут продолжить углублённую техническую работу и подготовку к турнирам.",
        ],
      },
      contact: {
        title: "Как с нами связаться",
        paragraphs: [
          "Быстрее всего ответ можно получить в WhatsApp или по телефону в часы работы студии. Также можно написать на почту или заполнить форму на этой странице — расскажите, для какого возраста ищете занятия, есть ли опыт в танцах и какие стили вам интересны, и мы предложим подходящие группы и время.",
          "Будем рады ответить на вопросы о ценах, записи, индивидуальных уроках, пробном занятии и расписании групп для детей и взрослых. Студия находится в Ришон-ле-Ционе; карта на странице показывает точное место, а ссылка открывает маршрут в Google Maps.",
          "Если вы недавно репатриировались или вам удобнее общаться по-русски или по-английски — просто пишите на удобном языке. Наша команда говорит на иврите, английском и русском.",
        ],
      },
      instructors: {
        title: "Занятия с нашими педагогами",
        paragraphs: [
          "Наши преподаватели ведут бальные и латиноамериканские танцы для детей, подростков и взрослых — от полных новичков до спортсменов. Каждый из них работает с группами разного уровня и даёт индивидуальные уроки, поэтому можно продолжать заниматься с тем же педагогом по мере роста.",
          "На каждом занятии преподаватель внимательно следит за каждым учеником, объясняет технику каждого шага и подстраивает темп под группу. Цель простая: стабильный прогресс, правильная техника и настоящее удовольствие от музыки и танца.",
          "Хотите узнать, кто ведёт конкретную группу? Посмотрите недельное расписание или свяжитесь с нами — мы с радостью подберём подходящее занятие и педагога для вас или вашего ребёнка.",
        ],
      },
      schedule: {
        title: "О расписании занятий",
        paragraphs: [
          "Занятия проходят в течение всей недели: группы для детей, подростков и взрослых уровней «начинающие», «продолжающие» и «продвинутые», а также индивидуальные уроки по договорённости. Команда студии регулярно обновляет расписание, поэтому время на этой странице всегда соответствует текущей неделе.",
          "Группы небольшие, чтобы каждый ученик получал личное внимание. Перед первым визитом рекомендуем связаться с нами, чтобы уточнить наличие мест в нужной группе и договориться о пробном занятии. Приходите минут за десять до начала, в удобной одежде и обуви с гладкой подошвой, и возьмите с собой воду.",
          "Не нашли удобное время? Индивидуальные уроки можно назначить и в другие часы — напишите нам в WhatsApp или позвоните, и мы подберём удобное время.",
        ],
      },
      news: {
        title: "Будьте в курсе",
        paragraphs: [
          "На этой странице собраны объявления студии: открытие новых групп для детей и взрослых, изменения в недельном расписании, мастер-классы, выступления, соревнования и часы работы в праздники. Новые записи появляются здесь сразу после публикации командой студии.",
          "Ищете что-то конкретное — например, когда стартует новая группа для начинающих или работает ли студия в праздники? Загляните на страницу расписания или свяжитесь с нами по телефону, в WhatsApp или по почте — мы с радостью поможем.",
          "В каждой записи указаны дата, основные детали и способ связаться или записаться. Стоит заглядывать сюда время от времени, особенно перед началом учебного года и перед праздниками, когда открываются новые группы и меняются часы работы.",
          "ETUDE — школа бальных и латиноамериканских танцев в Ришон-ле-Ционе с занятиями для любого возраста и уровня — от первого пробного урока до подготовки к соревнованиям.",
        ],
      },
    },
    home: {
      // Search-result title (<title>); the on-page H1 stays `title`.
      metaTitle: 'Школа бальных танцев в Ришон-ле-Ционе',
      metaDescription: 'Школа бальных и латиноамериканских танцев на Ротшильд 49, Ришон-ле-Цион. Группы для детей и взрослых, индивидуальные занятия. Запишитесь на пробный урок.',
      heroEyebrow: 'Бальные и латиноамериканские танцы в Ришон-ле-Ционе',
      heroTitle: 'Учитесь танцевать в своём темпе',
      heroSubtitle:
        'Школа танцев для детей и взрослых: групповые и индивидуальные занятия бальными и латиноамериканскими танцами — от первого шага до танцпола.',
      heroCtaPrimary: 'Бесплатное пробное занятие',
      heroCtaTrial: 'Записаться на пробное занятие',
      heroMessageFree: 'Здравствуйте! Хочу записаться на бесплатное пробное занятие в «Этюд»',
      heroMessageTrial: 'Здравствуйте! Хочу записаться на пробное занятие в «Этюд»',
      heroCtaSecondary: 'Смотреть расписание',
      introTitle: 'Студия танца с профессиональной и тёплой атмосферой',
      introBody:
        'Мы преподаём спортивные бальные танцы для любого возраста и уровня: от полных новичков до продвинутых танцоров. Каждое занятие построено так, чтобы вы ощущали реальный прогресс, при постоянной поддержке нашей команды.',
      introBody2:
        'Учитесь танцевать в своём темпе: в группах по уровню — для начинающих, продолжающих и продвинутых — или на индивидуальных занятиях, построенных вокруг ваших личных целей. Дети, подростки и взрослые находят у нас подходящее направление, а желающие могут продолжить в соревновательной программе.',
      introBody3:
        'На занятиях европейской программой изучают все пять танцев: медленный вальс, танго, венский вальс, медленный фокстрот и квикстеп, на латиноамериканских — самбу, ча-ча-ча, румбу, пасодобль и джайв. Кроме того, проходят спортивно-танцевальные занятия, сочетающие физическую подготовку, координацию и музыкальность. Студия находится в Ришон-ле-Ционе, а полное расписание занятий регулярно обновляется на сайте.',
      highlightsTitle: 'Почему ETUDE',
      highlights: [
        { title: 'Мировой уровень', body: 'Наши педагоги и ученики занимают высокие места в мировом рейтинге: Михаил Мокрушов и София Кемпф — 8-е место в мире (на 1 сентября 2026 года).' },
        { title: 'Подходит любому уровню', body: 'Группы для начинающих, продолжающих и продвинутых, а также индивидуальные занятия.' },
        { title: 'Разные стили', body: 'Бальные, латиноамериканские танцы и танцевальные мастер-классы в одном месте.' },
        { title: 'Индивидуальный подход', body: 'Небольшие группы и внимание к каждому ученику на каждом занятии.' },
      ],
      newsTitle: 'Что происходит в студии',
      ctaBandTitle: 'Готовы сделать первый шаг?',
      ctaBandBody: 'Оставьте свои данные, и мы свяжемся с вами со всей информацией о подходящих занятиях.',
      ctaBandButton: 'Оставить заявку',
    },
    about: {
      // Search-result title (<title>); the on-page H1 stays `title`.
      metaTitle: 'О нашей школе танцев в Ришон-ле-Ционе',
      metaDescription: '«Этюд» — школа бальных и латиноамериканских танцев в Ришон-ле-Ционе для любого возраста и уровня. Понятная методика, небольшие группы, тёплая атмосфера.',
      title: 'О школе ETUDE',
      intro: '«Этюд» (ETUDE) — школа танцев в Ришон-ле-Ционе, где преподают бальные и латиноамериканские танцы для любого возраста и уровня.',
      body1:
        'Студия была создана из убеждения, что танец — это не только спорт, но и способ почувствовать своё тело и музыку. Мы верим, что танцевать может научиться каждый, нужно лишь найти правильное место, чтобы начать.',
      body2:
        'Наша команда сопровождает учеников с самого первого шага, через группы по уровням, вплоть до индивидуальных занятий и соревнований. Занятия сочетают технику, музыкальность и удовольствие в поддерживающей и непринуждённой атмосфере.',
      valuesTitle: 'Наш подход',
      values: [
        { title: 'Профессионализм', body: 'Структурированная методика, которая развивается постепенно, соответственно уровню ученика.' },
        { title: 'Тёплая атмосфера', body: 'Студия, где комфортно ошибаться, тренироваться и расти.' },
        { title: 'Для любого возраста', body: 'От детских групп до взрослых — танец найдётся для любого этапа жизни.' },
      ],
    },
    classes: {
      // Search-result title (<title>); the on-page H1 stays `title`.
      metaTitle: 'Танцы для детей и взрослых в Ришон-ле-Ционе',
      metaDescription: 'Бальные и латиноамериканские танцы в Ришон-ле-Ционе: вальс, танго, ча-ча-ча, самба, румба. Группы для начинающих и продвинутых, детей и взрослых.',
      title: 'Занятия и программы',
      intro: 'Бальные и латиноамериканские танцы для детей и взрослых: три основных направления для любого уровня. Их можно сочетать в зависимости от ваших целей.',
      categories: [
        {
          title: 'Бальные танцы',
          body: 'Все пять танцев европейской программы: медленный вальс, танго, венский вальс, медленный фокстрот и квикстеп — классическая основа парного танца, изучается постепенно и точно.',
        },
        {
          title: 'Латиноамериканские танцы',
          body: 'Все пять латиноамериканских танцев: самба, ча-ча-ча, румба, пасодобль и джайв — ритм, энергия и музыкальность в каждом движении.',
        },
        {
          title: 'Спортивно-танцевальные занятия',
          body: 'Занятия, сочетающие физическую подготовку, координацию и танец — подходят для любого возраста, опыт не требуется.',
        },
      ],
      levelsTitle: 'Уровни обучения',
      levels: [
        { title: 'Начинающие', body: 'Предыдущий опыт не требуется — начинаем с самого первого шага.' },
        { title: 'Продолжающие', body: 'Для тех, кто уже знает основы и хочет двигаться дальше.' },
        { title: 'Продвинутые', body: 'Точная техническая работа, включая возможность соревновательного направления.' },
        { title: 'Индивидуальные занятия', body: 'Персональное сопровождение в вашем темпе, для любого уровня и цели.' },
      ],
      audiencesTitle: 'Для детей и взрослых',
      audiences: [
        { title: 'Дети и подростки', body: 'Детские группы по уровню: младшая, продвинутая детская и старшая конкурсная. Дети изучают европейскую и латиноамериканскую программы, координацию и работу в паре, а желающие переходят в конкурсное направление и выступают на отчётном концерте.' },
        { title: 'Взрослые', body: 'Хобби-группа для взрослых (18+) — для начинающих и продолжающих, а также индивидуальные занятия. Опыт не нужен, партнёр не нужен.' },
      ],
      faq: {
        title: 'Вопросы о занятиях',
        items: [
          { q: 'Нужен ли опыт?', a: 'Нет. В группах для начинающих учат с самого первого шага, а педагоги подстраивают темп под каждого ученика.' },
          { q: 'Нужно ли приходить с партнёром?', a: 'Нет, можно прийти одному или одной.' },
          { q: 'Что надеть на первое занятие?', a: 'Удобную одежду, в которой легко двигаться, и чистую обувь. Танцевальную обувь можно купить позже — педагоги подскажут, какая подойдёт.' },
          { q: 'Какие танцы вы преподаёте?', a: 'Все пять танцев европейской программы (медленный вальс, танго, венский вальс, медленный фокстрот и квикстеп), все пять латиноамериканских (самба, ча-ча-ча, румба, пасодобль и джайв), а также спортивно-танцевальные занятия.' },
          { q: 'Есть ли индивидуальные занятия?', a: 'Да, для любого уровня и любой цели. Напишите нам в WhatsApp — подберём удобное время.' },
        ],
      },
      cta: 'Свяжитесь с нами или посмотрите расписание для подробностей и записи.',
    },
    schedule: {
      // Search-result title (<title>); the on-page H1 stays `title`.
      metaTitle: 'Расписание занятий танцами в Ришон-ле-Ционе',
      metaDescription: 'Расписание занятий в школе танцев «Этюд», Ришон-ле-Цион: дни, время и группы по возрасту и уровню. Студия открыта ежедневно с 08:00 до 21:00.',
      title: 'Расписание',
      intro: 'Занятия проходят в течение всей недели. Полное расписание периодически обновляется — для подтверждения места рекомендуем связаться заранее.',
      placeholderNotice: 'Полное расписание будет добавлено в ближайшее время. Пока что студия открыта каждый день, {hours}.',
      columns: { day: 'День', time: 'Время', class: 'Занятие', level: 'Уровень' },
      weekLabel: 'Неделя',
    },
    instructors: {
      // Search-result title (<title>); the on-page H1 stays `title`.
      metaTitle: 'Преподаватели бальных танцев',
      metaDescription: 'Преподаватели школы танцев «Этюд»: Евгения Громова, Роман Мокрушов и Михаил Мокрушов. Бальные и латиноамериканские танцы в Ришон-ле-Ционе.',
      title: 'Преподаватели',
      intro: 'Сертифицированные, опытные преподаватели, которые сопровождают каждого ученика лично. Наши педагоги и ученики выступают на международных турнирах и занимают высокие места в мировом рейтинге.',
      placeholderNotice: 'Полные профили преподавателей будут добавлены в ближайшее время.',
    },
    pricing: {
      // Search-result title (<title>); the on-page H1 stays `title`.
      metaTitle: 'Запись на танцы и бесплатное пробное занятие',
      metaDescription: 'Как записаться на танцы в «Этюд», Ришон-ле-Цион. Стоимость зависит от направления, частоты и возраста; особые условия для репатриантов. Напишите нам.',
      metaDescriptionNoOlim: 'Как записаться на танцы в «Этюд», Ришон-ле-Цион. Стоимость зависит от направления, частоты занятий и возраста. Напишите нам в WhatsApp — подберём вариант.',
      metaTitleNoTrial: 'Запись на танцы в Ришон-ле-Ционе',
      title: 'Цены и запись',
      intro: 'Стоимость зависит от направления, частоты занятий и возраста. Будем рады подобрать для вас индивидуальное предложение.',
      contactForPricing: 'Для уточнения цен и процесса записи свяжитесь с нами в WhatsApp, по телефону или по email.',
      registrationStepsTitle: 'Как записаться',
      registrationSteps: [
        'Свяжитесь с нами и расскажите немного о себе и своих целях',
        'Запишитесь на пробное занятие или ознакомительную встречу',
        'Выберите подходящее направление и начните танцевать',
      ],
    },
    news: {
      // Search-result title (<title>); the on-page H1 stays `title`.
      metaTitle: 'Новости школы танцев',
      metaDescription: 'Новости школы танцев «Этюд» в Ришон-ле-Ционе: новые группы, мероприятия, соревнования и события студии.',
      title: 'Новости и обновления',
      intro: 'Всё, что происходит в студии — новые группы, мероприятия и обновления.',
      empty: 'Пока нет обновлений. Загляните позже.',
    },
    contact: {
      // Search-result title (<title>); the on-page H1 stays `title`.
      metaTitle: 'Контакты: Ротшильд 49, Ришон-ле-Цион',
      metaDescription: 'Контакты школы танцев «Этюд»: Ротшильд 49, Ришон-ле-Цион. Телефон и WhatsApp 054-779-8676, e-mail или форма на сайте. Ежедневно 08:00–21:00.',
      title: 'Контакты',
      intro: 'Будем рады услышать вас и помочь подобрать подходящее направление.',
      formTitle: 'Написать нам',
      formName: 'Полное имя',
      formEmail: 'Email (необязательно)',
      formPhone: 'Телефон',
      formMessage: 'Сообщение',
      formSubmit: 'Отправить',
      detailsTitle: 'Контактные данные',
      hoursTitle: 'Часы работы',
      mapTitle: 'Расположение студии',
      consent: {
        before: "Я прочитал(а) и принимаю ",
        terms: "Условия использования",
        between: " и ",
        privacy: "Политику конфиденциальности",
        after: "",
        required: "Чтобы отправить форму, примите Условия использования и Политику конфиденциальности.",
      },
    },
    schemaBusinessDescription:
      'ETUDE — школа бальных и латиноамериканских танцев в Ришон-ле-Ционе, предлагающая занятия для любого возраста и уровня.',
    testimonials: {
      title: 'Отзывы наших учеников',
      placeholderNotice: 'Приведённые ниже цитаты — временные примеры для демонстрации дизайна, они будут заменены на реальные отзывы учеников.',
      items: [
        {
          quote: 'Я начала без какого-либо опыта, а теперь не пропускаю ни одного занятия. Атмосфера очень поддерживающая, заниматься по-настоящему интересно.',
          role: 'Ученица, группа начинающих',
        },
        {
          quote: 'Мои дети ждут занятие каждую неделю. Команда терпеливая и профессиональная, виден реальный прогресс.',
          role: 'Родитель учеников студии',
        },
        {
          quote: 'Через год я перешёл в группу продвинутых, и техническая подготовка здесь на очень высоком уровне.',
          role: 'Ученик, группа продвинутых',
        },
      ],
    },
    promo: {
      badge: 'Специальное предложение',
      trialTitle: 'Первое групповое пробное занятие — бесплатно',
      trialBody: 'Приходите попробовать без каких-либо обязательств — первое групповое занятие у нас за наш счёт.',
      olimTitle: 'Особые условия для новых репатриантов',
      olimBody: 'Для новых репатриантов у нас особые условия на абонемент. Свяжитесь с нами, и мы расскажем все подробности.',
    },
    faq: {
      title: 'Часто задаваемые вопросы',
      items: [
        {
          q: 'Первое занятие действительно бесплатное?',
          a: 'Да — ваше первое групповое занятие у нас полностью бесплатно и без каких-либо обязательств.',
        },
        {
          q: 'Я новый репатриант — есть ли для меня особые условия?',
          a: 'Да, для новых репатриантов есть особые условия на абонемент. Свяжитесь с нами в WhatsApp, по телефону или по email, и мы всё подробно расскажем.',
        },
        {
          q: 'У меня совсем нет опыта в танцах — подойдёт ли мне это?',
          a: 'Безусловно. Наши группы для начинающих созданы именно для этого, а также можно записаться на индивидуальное занятие, если вы предпочитаете личный темп.',
        },
        {
          q: 'С какого возраста можно записаться?',
          a: 'У нас есть группы для любого возраста — от детей до взрослых, любого уровня подготовки.',
        },
        {
          q: 'Как записаться или забронировать пробное занятие?',
          a: 'Свяжитесь с нами в WhatsApp, по телефону или по email, и мы вместе подберём подходящее занятие.',
        },
      ],
    },
    privacy: {
      title: 'Политика конфиденциальности',
      updatedNote: 'Черновой вариант — рекомендуется юридическая проверка перед окончательной публикацией.',
      intro:
        'Ваша конфиденциальность важна для нас. Этот документ объясняет, какую информацию собирает сайт ETUDE, как мы её используем и с кем можем ею делиться.',
      sections: [
        {
          title: 'Какую информацию мы собираем',
          body: 'Когда вы заполняете контактную форму, мы собираем указанные вами имя, email, номер телефона и сообщение. Мы не собираем эту информацию автоматически — только когда вы сами решаете её отправить.',
        },
        {
          title: 'Сторонние сервисы',
          body: 'Контактная форма работает через внешний сервис (FormSubmit), который доставляет сообщение напрямую на нашу почту. При включении аналитика посещаемости сайта осуществляется через Google Analytics. Виджет доступности сайта (Tabnav) может загружать сторонний скрипт для предоставления инструментов доступности. У каждого из этих сервисов есть собственная политика конфиденциальности.',
        },
        {
          title: 'Файлы cookie',
          body: 'Сайт использует cookie Google Analytics, только если вы согласились на это в окне о cookies, — чтобы понимать общую статистику посещений. Если вы отказались, Google Analytics не загружается. Изменить выбор можно в любой момент по ссылке «Настройки cookies» внизу сайта.',
        },
        {
          title: 'Как мы используем вашу информацию',
          body: 'Мы используем предоставленную вами информацию исключительно для ответа на ваш запрос и организации занятий или уточнения деталей. Мы не продаём и не передаём ваши данные третьим лицам.',
        },
        {
          title: 'Хранение данных',
          body: 'Сообщения, отправленные через контактную форму, хранятся в нашей почте для дальнейшей связи и не сохраняются в отдельной базе данных.',
        },
        {
          title: 'Ваши права',
          body: 'Вы можете в любое время связаться с нами с просьбой ознакомиться, исправить или удалить личную информацию, отправленную через этот сайт.',
        },
        {
          title: 'Связаться с нами',
          body: 'По вопросам конфиденциальности свяжитесь с нами по телефону, WhatsApp или email — полные контактные данные указаны на странице «Контакты».',
        },
      ],
    },
    terms: {
      title: "Условия использования",
      updatedNote: "Первоначальный черновик — перед окончательной публикацией рекомендуется юридическая проверка.",
      intro:
        "Эти условия распространяются на использование сайта ETUDE и на обращения, отправленные через него. Пользуясь сайтом и отправляя контактную форму, вы соглашаетесь с этими условиями и с Политикой конфиденциальности.",
      sections: [
        {
          title: "О сайте",
          body: "Сайт принадлежит танцевальной школе ETUDE в Ришон-ле-Ционе и содержит информацию о занятиях, расписании, преподавателях и способах связи с нами.",
        },
        {
          title: "Информация на сайте",
          body: "Мы стараемся поддерживать информацию точной и актуальной, однако расписание, акции, цены и другие детали могут меняться. Обязательной является информация, которую студия подтверждает вам напрямую.",
        },
        {
          title: "Обращения и запись",
          body: "Отправка формы на сайте не является записью или бронированием места. Запись на занятие, пробный урок или в группу считается состоявшейся только после подтверждения студией. При отправке формы указывайте верные и полные данные.",
        },
        {
          title: "Интеллектуальная собственность",
          body: "Все материалы сайта — тексты, логотип, дизайн и изображения — принадлежат ETUDE или соответствующим правообладателям; их копирование, распространение и коммерческое использование без предварительного письменного согласия запрещены.",
        },
        {
          title: "Внешние ссылки и сервисы",
          body: "Сайт может содержать ссылки на сторонние сайты и сервисы (например, Google Maps, Instagram и WhatsApp). Мы не несём ответственности за их содержание и правила.",
        },
        {
          title: "Ограничение ответственности",
          body: "Сайт предоставляется «как есть». ETUDE не несёт ответственности за ущерб, возникший в результате использования сайта, технических сбоев или опоры на изменившуюся информацию.",
        },
        {
          title: "Изменения и применимое право",
          body: "Мы можем время от времени обновлять эти условия; действует версия, опубликованная на сайте. К этим условиям применяется законодательство Государства Израиль.",
        },
        {
          title: "Контакты",
          body: "С вопросами об условиях использования обращайтесь к нам по телефону, в WhatsApp или по почте — все контакты указаны на странице «Контакты».",
        },
      ],
    },
    hallRental: {
      metaTitle: 'Аренда зала для репетиций и праздников в Ришон-ле-Ционе',
      metaDescription: 'Два зала в аренду на Ротшильд 49, Ришон-ле-Цион: 135 м² и 32 м², паркет, звук, кондиционер, сценический свет. Для репетиций, праздников, семинаров и съёмок.',
      title: 'Аренда зала в Ришон-ле-Ционе',
      intro: 'В студии «Этюд» на Ротшильд 49 в Ришон-ле-Ционе сдаются два зала: большой — 135 м² и малый — 32 м². В обоих паркет, звуковая система, кондиционер и сценический свет. Залы можно арендовать для репетиций, дней рождения, мастер-классов и съёмок — каждый день с 08:00 до 21:00, от одного часа.',
      hallsTitle: 'Два зала',
      halls: [
        { title: 'Большой зал — 135 м²', body: 'Простор для репетиций коллективов и групп, дней рождения и праздников, мастер-классов и семинаров, видеосъёмок, где нужно место для движения.' },
        { title: 'Малый зал — 32 м²', body: 'Подходит для индивидуальных и парных тренировок, частных уроков, репетиций пары или небольшой группы и фотосъёмок.' },
      ],
      equipmentTitle: 'Что есть в залах',
      equipment: ['Паркет', 'Звуковая система', 'Кондиционер', 'Сценический свет'],
      usesTitle: 'Для чего можно арендовать',
      uses: [
        { title: 'Репетиции и тренировки', body: 'Для танцоров, коллективов и пар, которые готовятся к соревнованиям, выступлению или свадебному танцу.' },
        { title: 'Дни рождения и праздники', body: 'Просторное место для праздника с музыкой и светом. Можно добавить танцевальный мастер-класс с нашим педагогом.' },
        { title: 'Мастер-классы и семинары', body: 'Для занятий движением и танцем, лекций и встреч, где нужен свободный пол.' },
        { title: 'Фото- и видеосъёмки', body: 'Клипы, танцевальные съёмки, контент для соцсетей и портреты.' },
      ],
      bookingTitle: 'Часы и бронирование',
      bookingBody: 'Залы сдаются каждый день с 08:00 до 21:00, от одного часа, по свободному времени. Стоимость зависит от зала, продолжительности и времени. Напишите нам в WhatsApp дату, время и что вы планируете — мы пришлём предложение.',
      cta: 'Узнать свободное время в WhatsApp',
      whatsappText: 'Здравствуйте, хочу арендовать зал в «Этюде»',
      faq: {
        title: 'Вопросы об аренде зала',
        items: [
          { q: 'Какого размера залы?', a: 'Большой зал — 135 м², малый — 32 м².' },
          { q: 'Что есть в зале?', a: 'Паркет, звуковая система, кондиционер и сценический свет.' },
          { q: 'Когда можно арендовать и на сколько?', a: 'Каждый день с 08:00 до 21:00, от одного часа, по свободному времени.' },
          { q: 'Можно ли провести в зале день рождения?', a: 'Да. Зал можно арендовать для праздника, а также заказать танцевальный мастер-класс с одним из наших педагогов.' },
          { q: 'Сколько стоит?', a: 'Стоимость зависит от зала, продолжительности и времени. Напишите нам в WhatsApp — пришлём предложение.' },
        ],
      },
    },
    events: {
      metaTitle: 'Танцы на праздник и свадебный танец в Ришон-ле-Ционе',
      metaDescription: 'Танцевальные мастер-классы в нашем зале в Ришон-ле-Ционе: дни рождения, девичники, корпоративы и первый свадебный танец. Бальные, латина или социальные танцы.',
      title: 'Танцевальные мастер-классы для праздников и свадебный танец',
      intro: 'В «Этюде» на Ротшильд 49 в Ришон-ле-Ционе мы проводим танцевальные мастер-классы для праздников: дни рождения, девичники, корпоративы и тимбилдинги, а также ставим первый свадебный танец. Мастер-класс длится около часа–полутора в нашем зале, а после него праздник можно продолжить там же. На выбор — бальные, латиноамериканские или социальные танцы.',
      occasionsTitle: 'Для каких праздников',
      occasions: [
        { title: 'Дни рождения', body: 'Мастер-класс для именинника и гостей, а потом праздник продолжается в зале.' },
        { title: 'Девичники', body: 'Час танцев, смеха и движения для невесты и подруг с профессиональным педагогом.' },
        { title: 'Корпоративы и тимбилдинг', body: 'Танцевальная активность для команды: выйти из рутины и подвигаться вместе, даже если никто раньше не танцевал.' },
        { title: 'Первый свадебный танец', body: 'Поможем подготовить ваш первый танец на свадьбе в подходящем вам стиле и под выбранную музыку.' },
      ],
      stylesTitle: 'Стили',
      styles: ['Бальные танцы', 'Латина', 'Социальные танцы'],
      howTitle: 'Как это проходит',
      how: [
        'Пишете нам в WhatsApp: повод, дата и примерное число гостей.',
        'Вместе выбираем стиль и музыку.',
        'Приходите в наш зал на Ротшильд 49 на мастер-класс около часа–полутора с одним из наших педагогов.',
        'После мастер-класса праздник можно продолжить в зале.',
      ],
      hallLink: 'Подробнее о зале',
      cta: 'Договориться в WhatsApp',
      whatsappText: 'Здравствуйте, хочу заказать танцевальный мастер-класс на праздник',
      faq: {
        title: 'Вопросы о мастер-классах',
        items: [
          { q: 'Сколько длится мастер-класс?', a: 'Около часа–полутора. После него праздник можно продолжить в зале.' },
          { q: 'Где проходит мастер-класс?', a: 'В нашем зале на Ротшильд 49 в Ришон-ле-Ционе: паркет, звуковая система, кондиционер и сценический свет.' },
          { q: 'Нужен ли опыт?', a: 'Нет. Педагог подстроит мастер-класс под группу, даже если никто раньше не танцевал.' },
          { q: 'Какие стили можно выбрать?', a: 'Бальные, латиноамериканские или социальные танцы.' },
          { q: 'Сколько стоит?', a: 'Стоимость зависит от повода и числа гостей. Напишите нам в WhatsApp — пришлём предложение.' },
        ],
      },
    },
    accessibility: {
      title: 'Заявление о доступности',
      updatedNote: 'Последнее обновление: август 2026 г.',
      intro:
        'Команда ETUDE придаёт большое значение равному и доступному обслуживанию всех посетителей, включая людей с ограниченными возможностями. Мы стремимся сделать сайт доступным в соответствии с израильским стандартом (ת"י 5568) уровня AA, основанным на международных рекомендациях WCAG 2.1.',
      sections: [
        {
          title: 'Виджет доступности',
          body: 'На сайте установлен виджет доступности (Tabnav), позволяющий посетителям настраивать отображение сайта под свои потребности: увеличение текста, изменение контрастности, выделение ссылок, навигация с клавиатуры и другое. Откройте его с помощью значка доступности на сайте.',
        },
        {
          title: 'Что сделано на сайте',
          body: 'Сайт использует семантическую иерархическую структуру заголовков, полностью доступен для навигации с клавиатуры и содержит ссылку «Перейти к содержимому» в начале каждой страницы. У значимых изображений есть текстовые описания, язык и направление текста (справа налево или слева направо) каждой страницы указаны в коде, а вёрстка адаптирована для телефонов, планшетов и компьютеров.',
        },
        {
          title: 'Известные ограничения',
          body: 'Мы постоянно работаем над улучшением доступности сайта. Если вы столкнулись с элементом, который недостаточно доступен, будем благодарны, если вы сообщите нам об этом, чтобы мы могли оперативно это исправить.',
        },
        {
          title: 'Обращения по вопросам доступности',
          body: 'По любым вопросам, связанным с доступностью сайта, вы можете обратиться напрямую к координатору по доступности сайта.',
        },
      ],
      coordinatorTitle: 'Координатор по доступности',
    },
  },
} satisfies Record<Lang, unknown>;

export function t(lang: Lang) {
  return translations[lang];
}
