# Room uses and the words read as them

Read this before you give a room its use: every use Grid knows, the other words read as it, and the words of other languages.

- [The table](#the-table)

## The table

The word after a room's name in rooms text is its use, one of the words in the first column. A word in the middle column is read as the use on its row, in any capitals (`WC` is `toilet`), and `-` means no use. The right-hand column holds the words read in other languages, Spanish, German, French, Chinese and Japanese (`cocina`, `Flur`, `chambre`, `卧室`): each is a use's own name or a word that means it and nothing else. A word that is not in the table is not a use. Rooms text refuses it on its line, lists the uses it takes and writes nothing (`kennel` is refused); write `other` if no use fits, or `-` for none. Only a plan file reads it with no use, with a note that names it, so the checks that need a use skip the room. No other word is read as `bedroom`, `living` or `dining` but the old ones `parlour`, `parlor`, `sitting` and `box room`: the room size checks look at those, so only you choose them, in your own language or Grid's.

`building office` on its own line says what kind of building the plan is (`home`, `flats`, `office`, `shop`, `food`, `hotel`, `school`, `health`, `sport`, `assembly`, `industry`, `warehouse`, `parking`, `vessel`, `transport`, `culture`, `lab`, `custody` or `other`; a plain word such as `hospital`, `apartments`, `airport`, `museum` or `prison` is read as its kind); a floor line takes `building shop` for one floor.

| Use | Also read as this use | In other languages |
|---|---|---|
| `bedroom` | `box` | `dormitorio`, `Schlafzimmer`, `chambre`, `寝室`, `recámara`, `Schlafen`, `Kinderzimmer`, `Kind`, `卧室`, `主卧`, `次卧`, `主寝室`, `子供部屋`, `洋室` |
| `living` | `parlour`, `parlor`, `sitting` | `salón`, `Wohnzimmer`, `séjour`, `リビング`, `sala de estar`, `Wohnen`, `客厅`, `起居室`, `居間`, `リビングルーム` |
| `dining` | (only this word) | `comedor`, `Esszimmer`, `salle à manger`, `ダイニング`, `Essen`, `餐厅`, `食堂` |
| `kitchen` | `kitchenette` | `cocina`, `Küche`, `cuisine`, `キッチン`, `cocineta`, `Kochen`, `厨房`, `台所` |
| `bathroom` | `shower`, `showers`, `ensuite` | `baño`, `Bad`, `salle de bains`, `浴室`, `cuarto de baño`, `baño completo`, `Badezimmer`, `Duschbad`, `salle de bain`, `salle d'eau`, `卫生间`, `風呂`, `バスルーム`, `ユニットバス` |
| `toilet` | `wc`, `loo`, `lavatory`, `restroom`, `washroom` | `aseo`, `WC`, `toilettes`, `トイレ`, `medio baño`, `Gäste-WC`, `Toilette`, `厕所`, `洗手间`, `便所` |
| `utility` | `laundry`, `scullery`, `bryggers` | `lavadero`, `Hauswirtschaftsraum`, `buanderie`, `家事室`, `lavandería`, `cuarto de lavado`, `HWR`, `Waschküche`, `洗衣房`, `洗濯室`, `ランドリー` |
| `study` | (only this word) | `estudio`, `Arbeitszimmer`, `bureau d’étude`, `書斎`, `书房` |
| `office` | `offices`, `workspace` | `oficina`, `Büro`, `bureau`, `事務室`, `办公室`, `事務所` |
| `meeting` | `boardroom`, `conference` | `sala de reuniones`, `Besprechungsraum`, `salle de réunion`, `会議室`, `sala de juntas`, `会议室` |
| `reception` | (only this word) | `recepción`, `Empfang`, `accueil`, `受付` |
| `retail` | `shop`, `sales`, `servery` | `tienda`, `Verkaufsraum`, `commerce`, `店舗`, `local comercial` |
| `classroom` | `teaching` | `aula`, `Klassenraum`, `salle de classe`, `教室` |
| `treatment` | `consulting`, `consultation`, `examination`, `surgery` | `consulta`, `Behandlungsraum`, `salle de soins`, `診察室` |
| `waiting` | (only this word) | `sala de espera`, `Wartebereich`, `salle d’attente`, `待合室` |
| `sport` | `gym`, `fitness` | `sala de deporte`, `Sportraum`, `salle de sport`, `体育室`, `gimnasio` |
| `changing` | `locker`, `lockers` | `vestuario`, `Umkleide`, `vestiaire`, `更衣室` |
| `staff` | `staffroom` | `sala de personal`, `Personalraum`, `local du personnel`, `職員室` |
| `worship` | `prayer`, `pooja`, `puja`, `chapel` | `sala de culto`, `Andachtsraum`, `lieu de culte`, `礼拝室` |
| `assembly` | (only this word) | `salón de actos`, `Versammlungsraum`, `salle polyvalente`, `集会室` |
| `corridor` | `hallway`, `passage`, `landing`, `lobby`, `circulation` | `pasillo`, `Flur`, `couloir`, `廊下`, `vestíbulo`, `recibidor`, `distribuidor`, `Diele`, `dégagement`, `走廊`, `过道`, `玄关`, `通路` |
| `stair` | `stairs`, `staircase`, `stairwell` | `escalera`, `Treppenhaus`, `escalier`, `階段`, `escaleras`, `Treppe`, `楼梯`, `階段室` |
| `lift` | `elevator` | `ascensor`, `Aufzug`, `ascenseur`, `エレベーター`, `elevador`, `电梯` |
| `shaft` | `riser`, `duct`, `chase` | `patinillo`, `Installationsschacht`, `gaine`, `パイプシャフト` |
| `storage` | `store`, `stockroom`, `warehouse`, `closet`, `cupboard`, `pantry`, `larder`, `wardrobe`, `archive` | `almacén`, `Abstellraum`, `rangement`, `収納`, `trastero`, `despensa`, `alacena`, `bodega`, `vestidor`, `Speisekammer`, `cellier`, `placard`, `储藏室`, `储物间`, `衣帽间`, `納戸`, `物置`, `倉庫`, `クローゼット`, `押入れ` |
| `plant` | `plantroom`, `boiler` | `instalaciones`, `Technikraum`, `local technique`, `機械室`, `cuarto de máquinas`, `Heizraum`, `chaufferie` |
| `parking` | `garage`, `carpark` | `aparcamiento`, `Stellplatz`, `stationnement`, `駐車場`, `garaje`, `cochera`, `车库`, `車庫`, `ガレージ` |
| `platform` | `platforms` | `andén`, `Bahnsteig`, `quai`, `プラットホーム` |
| `concourse` | (only this word) | `vestíbulo general`, `Bahnhofshalle`, `hall principal`, `コンコース` |
| `ticketing` | `tickets`, `ticketing`, `tickethall` | `sala de billetes`, `Fahrkartenschalter`, `billetterie`, `券売所` |
| `checkin` | `bagdrop` | `facturación`, `Check-in`, `enregistrement`, `チェックインカウンター` |
| `security` | `screening` | `control de seguridad`, `Sicherheitskontrolle`, `contrôle de sûreté`, `保安検査場` |
| `gate` | `gates`, `boarding` | `puerta de embarque`, `Flugsteig`, `porte d’embarquement`, `搭乗口` |
| `ward` | `wards`, `bedbay`, `bedbays` | `sala de hospitalización`, `Krankenzimmer`, `chambre d’hospitalisation`, `病室` |
| `operating` | `theatre`, `operatingtheatre` | `quirófano`, `Operationssaal`, `salle d’opération`, `手術室` |
| `anteroom` | `ante`, `airlock` | `antesala`, `Vorraum`, `antichambre`, `前室` |
| `gallery` | `galleries`, `exhibition`, `exhibit` | `galería`, `Galerie`, `galerie`, `ギャラリー` |
| `auditorium` | `lecture`, `cinema` | `auditorio`, `Auditorium`, `auditorium`, `講堂` |
| `stage` | (only this word) | `escenario`, `Bühne`, `scène`, `舞台` |
| `foyer` | `foyers` | `foyer`, `Foyer`, `ホワイエ` |
| `library` | `libraries`, `reading` | `biblioteca`, `Bibliothek`, `bibliothèque`, `図書室` |
| `cafe` | `cafes`, `cafeteria`, `coffee` | `cafetería`, `Café`, `café`, `カフェ` |
| `bar` | `buffet`, `pub`, `bars` | `bar`, `Bar`, `バー` |
| `breakout` | (only this word) | `zona de descanso`, `Aufenthaltsbereich`, `espace de détente`, `休憩スペース` |
| `print` | `printing`, `printer`, `copy` | `sala de impresión`, `Druckerraum`, `salle de reprographie`, `印刷室` |
| `comms` | `server`, `servers`, `comm` | `sala de comunicaciones`, `Kommunikationsraum`, `local de télécommunications`, `通信室` |
| `phonebooth` | `phone`, `phonepod` | `cabina telefónica`, `Telefonbox`, `cabine téléphonique`, `電話ブース` |
| `focus` | `quiet` | `sala de concentración`, `Konzentrationsraum`, `salle de concentration`, `集中ブース` |
| `wellbeing` | `wellness` | `sala de bienestar`, `Ruheraum`, `espace bien-être`, `静養室` |
| `training` | (only this word) | `sala de formación`, `Schulungsraum`, `salle de formation`, `研修室` |
| `lab` | `laboratory`, `labs`, `laboratories` | `laboratorio`, `Labor`, `laboratoire`, `実験室` |
| `cleanroom` | `clean` | `sala blanca`, `Reinraum`, `salle blanche`, `クリーンルーム` |
| `cell` | `cells`, `detention` | `celda`, `Zelle`, `cellule`, `独房` |
| `prep` | `foodprep`, `preparation` | `preparación de alimentos`, `Vorbereitungsraum`, `préparation des repas`, `調理準備室` |
| `other` | (only this word) | `otro`, `sonstiger Raum`, `autre`, `その他` |
