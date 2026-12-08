/* 8.02.0 — the Christmas streets stop repeating themselves.
 *
 * Two complaints from the owner, both true.
 *
 * **The city was twenty-five copies of one sentence.** Every block of Christmas
 * City said the same thing — "Follow the brass stars set into the snowy
 * pavement" — with only its own name in front of it, so walking north, then east,
 * then north again felt like standing still. Each of the twenty-five blocks now
 * has its own ground written for it: what is built there, what it smells of, who
 * works there, what the snow does on that particular roof. The three fairground
 * rooms keep the words they already had.
 *
 * **Advent Row was twenty-five copies of one door.** "Advent Row · Door 3. Advent
 * Row, in front of the door numbered 3. Door 3 is sealed." Every door now has its
 * own face — the wreath, the knocker, the boots by the step, the light under it —
 * chosen from a bank of door images by the door's own number, so no two doors look
 * alike on the way up the row.
 *
 * Everything is written in English, Telugu and Hindi and read in the language
 * chosen in Settings, the same way the woods are. The district's own exits are
 * left exactly as the city lays them out; nothing here moves a door.
 */
(() => {
    'use strict';

    const Game = () => window.Game;
    const clean = value => String(value == null ? '' : value).trim();
    const langOf = () => String(window.Narration?.lang?.() || 'en').slice(0, 2);

    /* The twenty-five blocks, row by row, as the world builds them. */
    const BLOCKS = {
        'starlight_city_0_0': ['Carolers’ Arch', [
            'A stone arch spans the street and the choir stands under it out of the wind, breath rising in the lamplight.',
            'ఒక రాతి తోరణం వీధిని కలుపుతుంది; గాలి తగలని దాని కింద కోరస్ నిలబడి ఉంది, దీపాల వెలుగులో వాళ్ల శ్వాస కనిపిస్తోంది.',
            'पत्थर का एक मेहराब गली को जोड़ता है; हवा से बचकर उसके नीचे गायक मंडली खड़ी है, दीयों की रोशनी में साँस दिखती है।']],
        'starlight_city_0_1': ['Parcel Office', [
            'Parcels are stacked to the low windows in twine and brown paper, and the clerk stamps each one twice out of habit.',
            'కాగితం, దారంతో కట్టిన పార్సిల్స్ కిటికీల ఎత్తు వరకు పోగయ్యాయి; అలవాటుతో క్లర్క్ ప్రతిదానిపై రెండుసార్లు ముద్ర వేస్తాడు.',
            'सूत और भूरे कागज़ में लिपटे पार्सल खिड़कियों तक जमा हैं, और क्लर्क आदत से हर एक पर दो बार मुहर लगाता है।']],
        'starlight_city_0_2': ['Pinecone Exchange', [
            'Baskets of pinecones wait under a slate awning; the traders weigh them against a brass scale and pay in small coin.',
            'స్లేట్ పందిరి కింద పైన్‌కోన్ల బుట్టలు ఉన్నాయి; వర్తకులు వాటిని ఇత్తడి త్రాసుతో తూకం వేసి చిన్న నాణేలతో ఇస్తారు.',
            'स्लेट के शेड के नीचे चीड़ के शंकुओं की टोकरियाँ हैं; व्यापारी उन्हें पीतल के तराज़ू पर तौलकर छोटे सिक्कों में दाम देते हैं।']],
        'starlight_city_0_3': ['Toymaker Lane', [
            'Half-finished toys stand in the windows with their paint still wet, and a wooden horse waits on the step for its mane.',
            'సగం పూర్తయిన బొమ్మలు ఇంకా తడి రంగుతో కిటికీల్లో నిలబడ్డాయి; చెక్క గుర్రం తన జూలు కోసం మెట్టుపై వేచి ఉంది.',
            'आधे बने खिलौने अभी गीले रंग के साथ खिड़कियों में खड़े हैं, और लकड़ी का घोड़ा अपनी अयाल के लिए सीढ़ी पर प्रतीक्षा करता है।']],
        'starlight_city_0_4': ['Cocoa Terrace', [
            'A row of tables under braziers, cups left steaming while their owners warm their hands and talk about the weather.',
            'అగ్గిపెట్టెల కింద వరుసగా బల్లలు; కప్పులు ఆవిరి వదులుతున్నాయి, వాటి యజమానులు చేతులు వేడి చేసుకుంటూ వాతావరణం గురించి మాట్లాడుతున్నారు.',
            'अंगीठियों के नीचे कतार में मेज़ें हैं, कप भाप छोड़ते रह जाते हैं जबकि लोग हाथ सेंकते हुए मौसम की बात करते हैं।']],
        'starlight_city_1_0': ['Candle Chapel', [
            'Votive candles burn in rows on a stone tray, and the wax has run into the cracks of the floor over a hundred winters.',
            'రాతి తట్టలో వరుసలుగా మొక్కుబడి కొవ్వొత్తులు వెలుగుతున్నాయి; వంద శీతాకాలాల్లో మైనం నేల పగుళ్లలోకి కరిగింది.',
            'पत्थर की तश्तरी पर कतारों में मन्नत की मोमबत्तियाँ जलती हैं, और सौ सर्दियों में मोम फ़र्श की दरारों में बह गया है।']],
        'starlight_city_1_1': ['Ribbon Arcade', [
            'Red and gold ribbon hangs from every beam, and the spools are stacked so high that the top row touches the glass roof.',
            'ప్రతి దూలం నుంచి ఎరుపు, బంగారు రిబ్బన్లు వేలాడుతున్నాయి; చుట్టలు ఎంత ఎత్తు పోగయ్యాయంటే పై వరుస గాజు పైకప్పును తాకుతోంది.',
            'हर शहतीर से लाल और सुनहरी फीतें लटकती हैं, और रीलें इतनी ऊँची जमी हैं कि ऊपर की कतार काँच की छत छूती है।']],
        'starlight_city_1_2': ['Clockwork Lobby', [
            'Gears turn behind a brass grille and the whole lobby smells of oil; the little bell above the clock has been hidden for years.',
            'ఇత్తడి జాలకం వెనుక చక్రాలు తిరుగుతున్నాయి, లాబీలో నూనె వాసన; గడియారం పైన చిన్న గంట ఏళ్లుగా దాచబడి ఉంది.',
            'पीतल की जाली के पीछे पहिए घूमते हैं और पूरे कक्ष में तेल की गंध है; घड़ी के ऊपर की छोटी घंटी वर्षों से छिपी है।']],
        'starlight_city_1_3': ['Glassblower Court', [
            'The court glitters: broken glass is swept into a corner and the furnace makes the snow on the roof hiss.',
            'ఆవరణ మెరుస్తోంది: పగిలిన గాజు మూలకు దానబడింది, కొలిమి వల్ల కప్పుపై మంచు చిటపటమంటోంది.',
            'आँगन चमकता है: टूटा काँच एक कोने में बुहारा गया है और भट्टी से छत की बर्फ़ सिसकती है।']],
        'starlight_city_1_4': ['Music Box Theatre', [
            'The doors stand open on a dark hall where a single music box is playing to the empty seats.',
            'చీకటి హాలులోకి తలుపులు తెరిచి ఉన్నాయి; ఖాళీ కుర్చీలకు ఒకే ఒక సంగీత పెట్టె వాయిస్తోంది.',
            'अंधेरे हॉल की ओर दरवाज़े खुले हैं जहाँ एक संगीतमय डिब्बा खाली कुर्सियों के लिए बज रहा है।']],
        'starlight_city_2_0': ['Snowshoe Bridge', [
            'A narrow bridge of planks crosses a frozen channel, and snowshoes are hung on the rail in pairs for anyone who needs them.',
            'గడ్డకట్టిన కాలువపై ఇరుకైన చెక్క వంతెన ఉంది; అవసరమైన వారికోసం చెక్క పాదరక్షలు జంటలుగా కంచెపై వేలాడుతున్నాయి.',
            'जमी हुई नहर पर लकड़ी का सँकरा पुल है, और ज़रूरतमंद के लिए जोड़ों में स्नोशू रेलिंग पर टँगे हैं।']],
        'starlight_city_2_1': ['Fawn Meadow', [
            'A small meadow keeps its grass under the snow, and the fawns come here to stand in the lantern light where it is warm.',
            'చిన్న పచ్చిక మంచు కింద తన గడ్డిని కాపాడుకుంది; జింక పిల్లలు వెచ్చగా ఉండే దీపాల వెలుగులో నిలబడటానికి ఇక్కడికి వస్తాయి.',
            'छोटा मैदान बर्फ़ के नीचे अपनी घास बचाए है, और हिरण के बच्चे यहाँ दीयों की गर्म रोशनी में खड़े होने आते हैं।']],
        'starlight_city_2_2': ['Reindeer Crossing', [
            'Two paths meet where the reindeer walk, and there is more hoof than boot in the trodden snow.',
            'జింకలు నడిచే చోట రెండు దారులు కలుస్తాయి; తొక్కబడిన మంచులో బూట్ల కన్నా గిట్టల గుర్తులే ఎక్కువ.',
            'जहाँ बारहसिंगे चलते हैं वहाँ दो रास्ते मिलते हैं, और रौंदी बर्फ़ में जूतों से ज़्यादा खुरों के निशान हैं।']],
        'starlight_city_2_3': ['Lantern Orchard', [
            'Apple trees stand bare in rows, and a lantern hangs from each one so the orchard is never quite dark.',
            'యాపిల్ చెట్లు ఆకులు లేకుండా వరుసలుగా నిలబడ్డాయి; ఒక్కొక్కటి నుంచి దీపం వేలాడుతోంది, కాబట్టి తోట ఎప్పుడూ పూర్తిగా చీకటిగా ఉండదు.',
            'सेब के पेड़ बिना पत्तों के कतारों में खड़े हैं, और हर एक से लालटेन लटकती है, इसलिए बाग कभी पूरी तरह अंधेरा नहीं होता।']],
        'starlight_city_2_4': ['Sleighwright Yard', [
            'Half-built sleighs stand on trestles, their runners new and bright, and the smell of varnish is strong in the cold.',
            'సగం నిర్మించిన స్లైలు స్టాండ్లపై నిలబడ్డాయి, వాటి రన్నర్లు కొత్తగా మెరుస్తున్నాయి; చల్లదనంలో వార్నిష్ వాసన బలంగా ఉంది.',
            'आधी बनी स्लेज टेकुओं पर खड़ी हैं, उनके रनर नए और चमकीले हैं, और ठंड में वार्निश की गंध तेज़ है।']],
        'starlight_city_3_0': ['Ginger Gate', [
            'The gate is built of gingerbread bricks and repaired every year; the hinges are iron and the roof is icing gone hard.',
            'ఈ ద్వారం అల్లం-రొట్టె ఇటుకలతో కట్టబడింది, ప్రతి సంవత్సరం మరమ్మతు చేస్తారు; బందులు ఇనుపవి, కప్పు గట్టిపోయిన చక్కెర పూత.',
            'यह फाटक अदरक-रोटी की ईंटों से बना है और हर साल मरम्मत होता है; कब्ज़े लोहे के हैं और छत जमी हुई चीनी की परत है।']],
        'starlight_city_3_1': ['Peppermint Thicket', [
            'Peppermint grows where the kitchen throws its water, and the whole thicket smells sharp enough to clear a head cold.',
            'వంటశాల నీళ్లు పారే చోట పెప్పర్‌మింట్ పెరుగుతుంది; ఆ పొద మొత్తం వాసన జలుబును పోగొట్టేంత తీక్షణంగా ఉంది.',
            'जहाँ रसोई अपना पानी फेंकती है वहाँ पुदीना उगता है, और पूरी झाड़ी की गंध ज़ुकाम भगा देने जितनी तेज़ है।']],
        'starlight_city_3_2': ['Frostbell Hollow', [
            'Hollow ground, and the frostbells hanging in the trees ring thinly whenever the wind finds them.',
            'బోలుగా ఉన్న నేల; చెట్లలో వేలాడే మంచు గంటలు గాలి తగిలినప్పుడల్లా సన్నగా మోగుతాయి.',
            'धँसी हुई ज़मीन, और पेड़ों में लटकी बर्फ़-घंटियाँ जब भी हवा उन्हें छूती है पतली आवाज़ करती हैं।']],
        'starlight_city_3_3': ['Silver Fir Copse', [
            'Silver firs stand close together, and the snow that falls between them lands without a sound on a hundred years of needles.',
            'వెండి దేవదారు చెట్లు దగ్గరగా నిలబడ్డాయి; వాటి మధ్య పడే మంచు వంద సంవత్సరాల సూదులపై చప్పుడు లేకుండా జారుతుంది.',
            'चाँदी के देवदार पास-पास खड़े हैं, और उनके बीच गिरती बर्फ़ सौ साल की सुइयों पर बिना आवाज़ के बैठती है।']],
        'starlight_city_3_4': ['Snow Hare Warren', [
            'The bank is riddled with burrows, and the hares have worn the snow down to bare earth on their way in and out.',
            'ఒడ్డు బొరియలతో నిండి ఉంది; లోపలికి బయటకు వెళ్లే దారిలో కుందేళ్లు మంచును తొక్కి నేలను బయటపెట్టాయి.',
            'किनारा बिलों से भरा है, और खरगोशों ने आने-जाने में बर्फ़ रौंदकर मिट्टी दिखा दी है।']],
        'starlight_city_4_0': ['North Watch', [
            'A watchtower with no door and no stair, standing over the last street of the city; the wood begins beyond it.',
            'తలుపు లేని, మెట్లు లేని కావలి బురుజు నగరం చివరి వీధిపై నిలబడి ఉంది; దాని ఆవల అడవి మొదలవుతుంది.',
            'बिना दरवाज़े और बिना सीढ़ी की पहरा-मीनार शहर की आख़िरी गली पर खड़ी है; उसके आगे जंगल शुरू होता है।']],
        'starlight_city_4_1': ['Mistletoe Ridge', [
            'Mistletoe hangs from the ridge oaks, thick with white berries, and the ground below is a favourite place to stand and be kissed.',
            'కొండ ఓక్ చెట్ల నుంచి తెల్లని కాయలతో నిండిన మిస్టిల్టో వేలాడుతోంది; కింది నేల ముద్దాడటానికి ఇష్టమైన చోటు.',
            'कटक के बलूतों से सफ़ेद दानों से भरी बंडा-लता लटकती है, और नीचे की ज़मीन चुंबन के लिए पसंदीदा जगह है।']],
        'starlight_city_4_2': ['Grand Christmas Tree', [
            'The tree fills the square to the roofs, and its branches wait for glass balls, ribbon and a star; whatever the wood gave hangs there too.',
            'చెట్టు చత్వరాన్ని కప్పుల ఎత్తు వరకు నిండించింది; దాని కొమ్మలు గాజు బంతులు, రిబ్బన్, నక్షత్రం కోసం ఎదురుచూస్తున్నాయి; అడవి ఇచ్చినవి కూడా అక్కడే వేలాడుతున్నాయి.',
            'पेड़ चौक को छतों तक भर देता है, और उसकी डालियाँ काँच की गेंदों, फीते और सितारे की राह देखती हैं; जंगल ने जो दिया वह भी वहीं टँगा है।']],
        'starlight_city_4_3': ['Star Observatory', [
            'A brass telescope stands on the flat roof, and someone has chalked tonight’s brightest star on the rail beside it.',
            'చదునైన పైకప్పుపై ఇత్తడి దూరదర్శిని ఉంది; ఈ రాత్రి ప్రకాశవంతమైన నక్షత్రాన్ని ఎవరో దాని పక్క కంచెపై సుద్దతో రాశారు.',
            'सपाट छत पर पीतल की दूरबीन है, और किसी ने आज रात के सबसे चमकीले तारे को उसकी बगल की रेलिंग पर खड़िया से लिख दिया है।']],
        'starlight_city_4_4': ['Northern Lights Pier', [
            'A wooden pier runs out over black water, and the green light comes down so low that it seems to touch the end of it.',
            'నల్లని నీటిపై చెక్క స్టలం దూసుకుపోతుంది; పచ్చని వెలుగు అంత తక్కువకు దిగివస్తుంది, దాని చివరను తాకుతున్నట్టు అనిపిస్తుంది.',
            'काला पानी पार करती लकड़ी की पुलिया दूर तक जाती है, और हरी रोशनी इतनी नीचे उतरती है कि उसका सिरा छूती लगती है।']]
    };

    /* Twenty-five door faces, chosen by the door's own number. */
    const DOORS = [
        ['A wreath of fir and red ribbon hangs at eye height, and the brass number has been polished by hands.', 'దేవదారు, ఎరుపు రిబ్బన్ పూలహారం కంటి ఎత్తులో వేలాడుతోంది; ఇత్తడి నంబరు చేతుల తాకిడికి మెరిసిపోతోంది.', 'देवदार और लाल फीते का हार आँख की ऊँचाई पर टँगा है, और पीतल का अंक हाथों से घिसकर चमकता है।'],
        ['The knocker is a small iron hand, and the paint on the door has cracked along the panels.', 'కొట్టే గుర్తు చిన్న ఇనుప చేయి; తలుపు రంగు పలకల వెంట పగిలింది.', 'दस्तक देने वाला छोटा लोहे का हाथ है, और दरवाज़े का रंग पटरियों के साथ फटा है।'],
        ['Two pairs of wet boots stand beside the step, so someone is home and someone else has just gone in.', 'మెట్టు పక్కన రెండు జోడీల తడి బూట్లు ఉన్నాయి; ఎవరో ఇంట్లో ఉన్నారు, మరొకరు ఇప్పుడే లోపలికి వెళ్లారు.', 'सीढ़ी के पास दो जोड़ी गीले जूते रखे हैं, यानी कोई घर में है और कोई अभी भीतर गया है।'],
        ['A thin line of warm light shows under the door and moves when someone walks past it.', 'తలుపు కింద సన్నని వెచ్చని వెలుగు కనిపిస్తోంది; ఎవరైనా దాని ముందు నడిచినప్పుడు అది కదులుతుంది.', 'दरवाज़े के नीचे गर्म रोशनी की पतली रेखा दिखती है और कोई सामने से गुज़रे तो हिल जाती है।'],
        ['There is a chalk mark on the frame at a child’s height, and a second one above it.', 'బాలుడి ఎత్తులో బంధంపై సుద్ద గుర్తు ఉంది, దానికి పైన మరో గుర్తు.', 'चौखट पर बच्चे की ऊँचाई पर खड़िया का निशान है और उसके ऊपर एक और।'],
        ['The door has been painted so many times that its edges have gone soft as bread.', 'తలుపుకు ఎన్నోసార్లు రంగు వేసినందున దాని అంచులు రొట్టెలా మెత్తబడ్డాయి.', 'दरवाज़े पर इतनी बार रंग चढ़ा है कि उसके किनारे रोटी जैसे नरम हो गए हैं।'],
        ['A boot scraper sits in the snow, and the iron of it is worn bright in the middle.', 'మంచులో బూట్లు తుడిచే ఇనుప పరికరం ఉంది; దాని మధ్య భాగం అరిగి మెరుస్తోంది.', 'बर्फ़ में जूते साफ़ करने की लोहे की पट्टी है, और उसका बीच घिसकर चमकता है।'],
        ['The door stands a little open on a dark hall that smells of beeswax.', 'తలుపు కొద్దిగా తెరిచి ఉంది; లోపలి చీకటి హాలులో తేనె మైనం వాసన.', 'दरवाज़ा थोड़ा खुला है और भीतर के अंधेरे हॉल में मोम की गंध है।'],
        ['A brass plate below the number has a name on it, worn down to three letters.', 'నంబరు కింద ఇత్తడి పలకపై పేరు ఉంది, అది అరిగి మూడు అక్షరాలే మిగిలాయి.', 'अंक के नीचे पीतल की पट्टी पर नाम है, जो घिसकर तीन अक्षर ही रह गया है।'],
        ['Ivy has been trained round the frame and is kept clipped, so someone minds this door.', 'బంధం చుట్టూ ఐవీ తీగ పెంచి కత్తిరిస్తున్నారు; ఈ తలుపును ఎవరో చూసుకుంటున్నారు.', 'चौखट के चारों ओर आइवी लता सँवारी और काटी गई है, यानी कोई इस दरवाज़े का ध्यान रखता है।'],
        ['The step has been swept, and the broom is still leaning where it was put down.', 'మెట్టు ఊడ్చి ఉంది; చీపురు పెట్టిన చోటే ఆనుకొని ఉంది.', 'सीढ़ी बुहरी हुई है और झाड़ू वहीं टिकी है जहाँ रखी गई थी।'],
        ['A string of small bells hangs on the latch, quiet until the door is used.', 'గడియపై చిన్న గంటల వరుస వేలాడుతోంది; తలుపు తెరిచే వరకు అవి మౌనంగా ఉంటాయి.', 'कुंडी पर छोटी घंटियों की माला लटकी है, जो दरवाज़ा खुलने तक चुप रहती है।'],
        ['Frost has grown across the window beside it in feathers, and a hand has wiped one clear pane.', 'పక్క కిటికీపై మంచు ఈకల్లా పెరిగింది; ఒకరు ఒక గాజు పలకను తుడిచి శుభ్రం చేశారు.', 'बगल की खिड़की पर पाला पंखों जैसा जमा है, और किसी ने एक शीशा पोंछकर साफ़ किया है।'],
        ['The number has been repainted by hand, and the brush went a little wide of the stencil.', 'నంబరును చేతితో తిరిగి రాశారు; కుంచె స్టెన్సిల్ దాటి కొద్దిగా జరిగింది.', 'अंक हाथ से फिर रंगा गया है और ब्रश स्टेंसिल से थोड़ा बाहर चला गया।'],
        ['A cat sits on the step as if it has always been there.', 'ఎప్పటి నుంచో అక్కడే ఉన్నట్టు ఒక పిల్లి మెట్టుపై కూర్చుంది.', 'एक बिल्ली सीढ़ी पर ऐसे बैठी है जैसे वह हमेशा से वहीं हो।'],
        ['The door is hung with a dried orange studded with cloves, and it still smells of summer.', 'ఎండిన నారింజను లవంగాలతో గుచ్చి తలుపుకు వేలాడదీశారు; దాని నుంచి ఇంకా వేసవి వాసన వస్తోంది.', 'सूखे संतरे में लौंग लगाकर दरवाज़े पर टाँगा है, और उससे अब भी गर्मियों की गंध आती है।'],
        ['Snow has drifted against the bottom of the door and nobody has opened it today.', 'తలుపు కింద మంచు పోగైంది; ఈ రోజు ఎవరూ తెరవలేదు.', 'दरवाज़े के नीचे बर्फ़ जम गई है और आज किसी ने उसे खोला नहीं।'],
        ['There is a horseshoe above the frame, hung the right way up, and a nail that missed beside it.', 'బంధం పైన గుర్రపు లాడం సరిగ్గా వేలాడదీశారు; పక్కన తప్పిన మేకు ఒకటి ఉంది.', 'चौखट के ऊपर घोड़े की नाल सही दिशा में टँगी है, और बगल में चूकी हुई एक कील।'],
        ['The paint on the door is the same green as the shutters, and the shutters are shut.', 'తలుపు రంగు కిటికీ తలుపుల పచ్చ రంగే; కిటికీ తలుపులు మూసి ఉన్నాయి.', 'दरवाज़े का रंग खिड़की के पल्लों जैसा हरा है, और पल्ले बंद हैं।'],
        ['A sack of firewood leans against the wall beside it, half empty.', 'పక్క గోడకు కట్టెల సంచి ఆనించి ఉంది, సగం ఖాళీ.', 'बगल की दीवार से जलाने की लकड़ी की बोरी टिकी है, आधी खाली।'],
        ['The handle is warm, because someone has just let go of it.', 'గుండు వెచ్చగా ఉంది, ఎవరో ఇప్పుడే దాన్ని వదిలారు.', 'हत्था गर्म है, क्योंकि किसी ने अभी उसे छोड़ा है।'],
        ['A child’s drawing is pinned to the door with two nails: a tree, and a bird above it.', 'రెండు మేకులతో పిల్లవాడి బొమ్మ తలుపుకు అతికించారు: ఒక చెట్టు, దాని పైన ఒక పక్షి.', 'दो कीलों से बच्चे का चित्र दरवाज़े पर टँगा है: एक पेड़, और उसके ऊपर एक पक्षी।'],
        ['The step is worn into a shallow bowl by a hundred years of feet.', 'వంద సంవత్సరాల అడుగులతో మెట్టు లోతుగా అరిగి గుండ్రంగా మారింది.', 'सौ साल के कदमों से सीढ़ी घिसकर उथला कटोरा बन गई है।'],
        ['A lantern hangs beside it, lit, and the wick has been trimmed recently.', 'పక్కన దీపం వేలాడుతోంది, వెలుగుతోంది; వత్తిని ఇటీవలే కత్తిరించారు.', 'बगल में लालटेन टँगी है, जल रही है, और बत्ती हाल ही में काटी गई है।'],
        ['The whole street is quiet here, and the door is the only one with its wreath still fresh.', 'ఇక్కడ వీధి మొత్తం నిశ్శబ్దం; పూలహారం ఇంకా తాజాగా ఉన్న ఏకైక తలుపు ఇదే.', 'यहाँ पूरी गली शांत है, और यही वह दरवाज़ा है जिसका हार अभी ताज़ा है।']
    ];

    const Streets = {
        BLOCKS,
        DOORS,

        /** Which block this is, from its place on the grid. */
        blockKey(id) {
            return /^starlight_city_\d_\d$/.test(clean(id)) ? clean(id) : null;
        },

        /** The door's number, or 0 when this is not a door. */
        doorNumber(id) {
            const row = /^starlight_advent_row_(\d+)$/.exec(clean(id));
            return row ? Number(row[1]) : 0;
        },

        /** The description of one Christmas place, in the chosen language. */
        line(id, location, language = langOf()) {
            const lang = String(language || 'en').slice(0, 2);
            const column = lang === 'te' ? 1 : lang === 'hi' ? 2 : 0;
            const block = BLOCKS[this.blockKey(id)];
            if (block) {
                const name = clean(location?.name) || block[0];
                return `${name}. ${block[1][column]}`;
            }
            const number = this.doorNumber(id);
            if (number) {
                const face = DOORS[(number - 1) % DOORS.length];
                const sealed = this.sealed(id, location);
                const head = clean(location?.name) || `Advent Row · Door ${number}`;
                const tail = sealed
                    ? (column === 1 ? ' తలుపు మూసి ఉంది.' : column === 2 ? ' दरवाज़ा बंद है।' : ' The door is sealed.')
                    : (column === 1 ? ' తలుపు తెరిచి ఉంది.' : column === 2 ? ' दरवाज़ा खुला है।' : ' The door stands open.');
                return `${head}. ${face[column]}${tail}`;
            }
            return clean(location?.description);
        },

        /** Is this door still sealed tonight? The Advent Row owns that answer. */
        sealed(id, location) {
            // The calendar knows which night it is; ask it first, and only read the
            // words when there is no calendar to ask (a save from another street).
            const number = this.doorNumber(id);
            if (number && typeof window.AdventCalendar?.doorState === 'function') {
                try {
                    const state = window.AdventCalendar.doorState(number);
                    if (state) return state !== 'open' && state !== 'past';
                } catch { /* ask the words instead */ }
            }
            const text = clean(location?.description);
            if (/latch still works|spills across the snow|stands open|తెరిచి|खुला/i.test(text)) return false;
            if (/sealed|waits for December|opens only on December|మూసి|बंद/i.test(text)) return true;
            return true;
        },

        /** Write the words into the world, once. */
        installWorld() {
            const locations = window.WorldData?.locations;
            if (!locations) return 0;
            let changed = 0;
            for (const [id, location] of Object.entries(locations)) {
                if (this.blockKey(id) && BLOCKS[id]) {
                    location.descriptionOld = location.descriptionStale || location.descriptionOld || location.description;
                    location.description = this.line(id, location, 'en');
                    // The map's own line is the first sentence, so a screen reader
                    // hears the new place and not the old shared one.
                    const stop = location.description.search(/\.\s/);
                    const first = stop === -1 ? location.description : location.description.slice(0, stop + 1);
                    location.accessibleDescription = `Christmas City, ${clean(location.name)}. ${first}`;
                    changed++;
                }
                // A door keeps the Advent Row's own description in place, because
                // that is where the calendar writes whether it is sealed tonight.
                // Its face is written at the moment the hero looks at it.
            }

            // Exits are left exactly as the world lays them out: Carolers' Arch
            // opens west into the Advent Gate and the gate opens west back to the
            // arch, so the pair was always reciprocal, and the gate's east door is
            // Candy Cane Lane. Nothing here moves a door.
            return changed;
        },

        /** Read the place in the chosen language. */
        installReading(game) {
            if (!game || game.christmasStreetsInstalled) return false;
            game.christmasStreetsInstalled = true;
            const look = game.look?.bind(game);
            if (!look) return false;
            game.look = function () {
                const id = this.state?.location;
                const location = window.WorldData?.locations?.[id];
                const isBlock = !!Streets.blockKey(id);
                const isDoor = !!Streets.doorNumber(id);
                if (!location || (!isBlock && !isDoor)) return look();
                const was = location.description;
                location.description = Streets.line(id, location, langOf());
                try { return look(); } finally { location.description = was; }
            };
            return true;
        },

        install() {
            const game = Game();
            const changed = this.installWorld();
            if (game) this.installReading(game);
            return { changed };
        }
    };

    window.ChristmasStreets = { Streets, install: () => Streets.install() };

    const begin = () => Streets.install();
    if (window.WorldData) begin();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin);
    else begin();
    let tries = 0;
    const retry = () => {
        if (window.WorldData && !window.Game?.christmasStreetsInstalled) Streets.install();
        if (window.Game?.christmasStreetsInstalled) return;
        if (++tries > 60) return;
        setTimeout(retry, 250);
    };
    setTimeout(retry, 250);
})();
