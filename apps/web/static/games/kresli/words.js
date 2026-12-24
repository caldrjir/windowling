'use strict';
// ── KRESLI A HÁDEJ · slova ("česky|anglicky") ───────────────────────────────
// Dvojice odděluje mezera, "_" je mezera uvnitř pojmu. Uhodnout jde českou i anglickou podobu (bez diakritiky, mezer a velkých písmen).
// Lehká: věci, které nakreslí každý. Střední: víc tahů nebo nápad. Těžká: činnosti, místa a pojmy.
const KresliWords = {
  easy: `kočka|cat pes|dog dům|house strom|tree slunce|sun měsíc|moon hvězda|star auto|car kolo|bicycle ryba|fish
    pták|bird květina|flower jablko|apple banán|banana míč|ball kniha|book hrnek|mug klobouk|hat brýle|glasses
    deštník|umbrella srdce|heart oko|eye ruka|hand noha|foot zub|tooth klíč|key lampa|lamp židle|chair stůl|table
    postel|bed hodiny|clock telefon|phone dort|cake zmrzlina|ice_cream pizza|pizza vajíčko|egg sýr|cheese mrkev|carrot houba|mushroom
    hrad|castle loď|boat vlak|train letadlo|plane raketa|rocket mrak|cloud déšť|rain sněhulák|snowman duha|rainbow blesk|lightning
    had|snake myš|mouse slon|elephant žirafa|giraffe kráva|cow prase|pig ovce|sheep kůň|horse kachna|duck žába|frog
    motýl|butterfly pavouk|spider šnek|snail včela|bee kytara|guitar buben|drum zvonek|bell svíčka|candle dárek|gift balónek|balloon
    tričko|t-shirt bota|shoe ponožka|sock rukavice|glove čepice|cap koruna|crown prsten|ring nůžky|scissors tužka|pencil kladivo|hammer
    hruška|pear třešně|cherries jahoda|strawberry citron|lemon ananas|pineapple hrozny|grapes chleba|bread párek|sausage lízátko|lollipop sušenka|cookie
    okno|window dveře|door plot|fence most|bridge hora|mountain sopka|volcano ostrov|island palma|palm_tree kaktus|cactus list|leaf
    žebřík|ladder kostka|dice papírový_drak|kite robot|robot duch|ghost klaun|clown pirát|pirate kouzelník|wizard princezna|princess král|king
    sova|owl tučňák|penguin velryba|whale žralok|shark chobotnice|octopus krab|crab medvěd|bear lev|lion opice|monkey zajíc|rabbit`,
  normal: `maják|lighthouse ponorka|submarine vrtulník|helicopter traktor|tractor bagr|excavator sanitka|ambulance hasič|firefighter policista|police_officer
    kovboj|cowboy rytíř|knight čarodějnice|witch upír|vampire mumie|mummy mořská_panna|mermaid jednorožec|unicorn dinosaurus|dinosaur drak|dragon
    sněžný_muž|yeti mimozemšťan|alien astronaut|astronaut potápěč|diver lyžař|skier surfař|surfer kuchař|chef malíř|painter zahradník|gardener
    houpačka|swing skluzavka|slide kolotoč|carousel stan|tent táborák|campfire batoh|backpack kompas|compass mapa|map dalekohled|telescope
    mikroskop|microscope teploměr|thermometer magnet|magnet baterie|battery žárovka|light_bulb zásuvka|socket vysavač|vacuum_cleaner pračka|washing_machine
    lednička|fridge trouba|oven toustovač|toaster vidlička|fork lžíce|spoon pánev|frying_pan konvice|kettle sklenice|glass talíř|plate
    kartáček|toothbrush hřeben|comb zrcadlo|mirror ručník|towel vana|bathtub sprcha|shower záchod|toilet polštář|pillow peřina|duvet
    pyramida|pyramid iglú|igloo mrakodrap|skyscraper kostel|church větrný_mlýn|windmill fontána|fountain semafor|traffic_light přechod|crosswalk
    kotva|anchor poklad|treasure kormidlo|steering_wheel padák|parachute horkovzdušný_balón|hot_air_balloon vzducholoď|airship kolejnice|rails
    housle|violin klavír|piano trubka|trumpet mikrofon|microphone sluchátka|headphones fotoaparát|camera televize|television počítač|computer
    slunečnice|sunflower růže|rose tulipán|tulip kopretina|daisy kaštan|chestnut šiška|pine_cone žalud|acorn
    ježek|hedgehog veverka|squirrel netopýr|bat klokan|kangaroo zebra|zebra krokodýl|crocodile želva|turtle papoušek|parrot plameňák|flamingo
    jezevec|badger mravenec|ant beruška|ladybird vážka|dragonfly medúza|jellyfish hvězdice|starfish mušle|seashell kapr|carp
    sněhová_vločka|snowflake tornádo|tornado vodopád|waterfall jeskyně|cave poušť|desert duna|dune ledovec|glacier
    vánoční_stromeček|christmas_tree perníček|gingerbread_man adventní_věnec|advent_wreath kapr_ve_vaně|carp_in_a_bathtub sáně|sled
    brusle|ice_skates lyže|skis snowboard|snowboard koloběžka|scooter skateboard|skateboard trampolína|trampoline činka|dumbbell
    hamburger|hamburger hranolky|french_fries hotdog|hot_dog špagety|spaghetti palačinka|pancake vafle|waffle popcorn|popcorn
    knedlík|dumpling řízek|schnitzel polévka|soup koláč|pie meloun|watermelon kokos|coconut avokádo|avocado brokolice|broccoli`,
  hard: `ozvěna|echo stín|shadow sen|dream vzpomínka|memory gravitace|gravity elektřina|electricity magnetismus|magnetism
    zatmění|eclipse polární_záře|aurora kometa|comet černá_díra|black_hole galaxie|galaxy satelit|satellite meteorit|meteorite
    zemětřesení|earthquake povodeň|flood lavina|avalanche bouřka|thunderstorm mlha|fog kroupy|hail jinovatka|frost
    svatba|wedding narozeniny|birthday pohřeb|funeral promoce|graduation stěhování|moving_house dovolená|holiday piknik|picnic
    divadlo|theatre kino|cinema cirkus|circus muzeum|museum knihovna|library nemocnice|hospital letiště|airport nádraží|railway_station
    zoo|zoo akvárium|aquarium farma|farm továrna|factory přístav|harbour staveniště|building_site hřbitov|cemetery
    chrápání|snoring kýchání|sneezing zívání|yawning škytavka|hiccups šimrání|tickling žonglování|juggling
    rybaření|fishing lezení|climbing plavání|swimming potápění|diving běh|running skok_do_dálky|long_jump lukostřelba|archery
    šerm|fencing box|boxing karate|karate jóga|yoga tanec|dancing balet|ballet zpěv|singing
    hádka|argument objetí|hug polibek|kiss tajemství|secret lež|lie překvapení|surprise strach|fear
    závist|envy štěstí|happiness smutek|sadness únava|tiredness nuda|boredom zamilovanost|being_in_love
    selfie|selfie wifi|wifi heslo|password virus|virus internet|internet videohovor|video_call emoji|emoji
    recyklace|recycling demokracie|democracy volby|election daně|taxes inflace|inflation reklama|advertisement
    evoluce|evolution fotosyntéza|photosynthesis koloběh_vody|water_cycle ozónová_díra|ozone_hole skleníkový_efekt|greenhouse_effect
    přesýpací_hodiny|hourglass kyvadlo|pendulum ozubené_kolo|gear kladka|pulley páka|lever přehrada|dam
    labyrint|maze puzzle|jigsaw šachy|chess domino|dominoes karty|playing_cards kulečník|billiards
    sněžení|snowfall západ_slunce|sunset východ_slunce|sunrise půlnoc|midnight víkend|weekend pondělí|monday
    zubař|dentist kadeřník|hairdresser pošťák|postman detektiv|detective vědec|scientist soudce|judge
    hlas|voice vůně|smell chuť|taste ticho|silence hluk|noise rychlost|speed čas|time`,
};
// Rozdělí seznamy na dvojice [cs, en] ("_" je mezera ve víceslovných pojmech).
for (const k of Object.keys(KresliWords)) KresliWords[k] = KresliWords[k].trim().split(/\s+/).map(w => w.split('|').map(x => x.replace(/_/g, ' ')));
