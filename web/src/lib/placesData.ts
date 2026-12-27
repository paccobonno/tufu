// Villes (données GeoNames, CC BY 4.0), aéroports et ports proposés à la saisie d'une adresse.
// Une ligne = nom|latitude|longitude|pays (vide = Maroc)|autres écritures. Les plus grandes villes d'abord.
export const CITIES = `Casablanca|33.588|-7.611||الدار البيضاء كازا
Rabat|34.013|-6.833||الرباط
Fès|34.033|-5||فاس fez
Salé|34.053|-6.798||سلا
Marrakech|31.634|-8||مراكش marrakesh
Agadir|30.42|-9.598||أكادير
Tanger|35.767|-5.8||طنجة tangier
Meknès|33.894|-5.547||مكناس
Oujda|34.681|-1.909||وجدة
Al Hoceïma|35.252|-3.937||الحسيمة
Kénitra|34.261|-6.58||القنيطرة
Tétouan|35.578|-5.368||تطوان
Témara|33.929|-6.907||تمارة
Safi|32.299|-9.237||آسفي
Laâyoune|27.142|-13.188||العيون
Mohammedia|33.686|-7.383||المحمدية
Khouribga|32.881|-6.906||خريبكة
Béni Mellal|32.337|-6.35||بني ملال
El Jadida|33.257|-8.509||الجديدة
Taza|34.21|-4.01||تازة
Nador|35.168|-2.934||الناظور
Settat|33.001|-7.617||سطات
Larache|35.193|-6.156||العرائش
Ksar El Kébir|35|-5.904||القصر الكبير
Khémisset|33.824|-6.066||الخميسات
Guelmim|28.987|-10.057||كلميم
Berrechid|33.266|-7.588||برشيد
Errachidia|31.931|-4.427||الرشيدية
Oued Zem|32.863|-6.574
Fquih Ben Salah|32.502|-6.688||الفقيه بن صالح
Taourirt|34.407|-2.897||تاوريرت
Berkane|34.92|-2.32||بركان
Sidi Slimane|34.265|-5.926||سيدي سليمان
Dakhla|23.685|-15.958||الداخلة
Sidi Kacem|34.221|-5.708||سيدي قاسم
Khénifra|32.935|-5.662||خنيفرة
Ifrane|33.527|-5.11||إفران
Taroudant|30.47|-8.877||تارودانت
Essaouira|31.512|-9.77||الصويرة
Tiflet|33.895|-6.306
Ouled Teima|30.395|-9.209
Sefrou|33.832|-4.828
Youssoufia|32.246|-8.529
Tan-Tan|28.438|-11.103||طانطان
Ouezzane|34.796|-5.578||وزان
Guercif|34.226|-3.354||جرسيف
Ouarzazate|30.919|-6.893||ورزازات
Tiznit|29.697|-9.732||تيزنيت
Fnideq|35.849|-5.357
Azrou|33.434|-5.221||أزرو
Midelt|32.685|-4.745||ميدلت
Skhirat|33.853|-7.032
Souk El Arbaa du Gharb|34.687|-6.003
Jerada|34.31|-2.16
Es-Semara|26.738|-11.672||السمارة
Kasbat Tadla|32.598|-6.268
Sidi Bennour|32.652|-8.428
Imzouren|35.146|-3.851
Martil|35.617|-5.275
Azemmour|33.29|-8.342
Tinghir|31.515|-5.533||تنغير
Chefchaouen|35.169|-5.264||شفشاون
Al Aroui|35.011|-3.009
El Aïoun Sidi Mellouk|34.583|-2.506
Zagora|30.332|-5.838||زاكورة
Taounate|34.537|-4.64
Sidi Yahia du Gharb|34.305|-6.304
Zaïo|34.943|-2.733
Asilah|35.465|-6.034
Bouarfa|32.534|-1.962
El Hajeb|33.688|-5.371
Mechra Bel Ksiri|34.574|-5.956
Bouznika|33.789|-7.16
Tahla|34.05|-4.422
Erfoud|31.435|-4.233
Setti Fatma|31.225|-7.678
Rissani|31.283|-4.266
Sidi Ifni|29.38|-10.173
Ahfir|34.954|-2.1
Oulmes|33.426|-6.001
Bni Bouayach|35.105|-3.84
Aïn Beni Mathar|34.01|-2.032
Boujniba|32.9|-6.775
Kelaat M'Gouna|31.246|-6.133
Nouaceur|33.38|-7.619||النواصر
Figuig|32.109|-1.229
Targuist|34.938|-4.319
Foum El Oued|27.096|-13.416
Midar|34.94|-3.533
M'Hamid El Ghizlane|29.82|-5.72
Zag|28.022|-9.294
Guelta Zemmour|25.143|-12.372
Oualidia|32.734|-9.031
Tarfaya|27.939|-12.926
Aïn Leuh|33.29|-5.339
Taghazout|30.543|-9.711
Tafraout|29.724|-8.975
Oukaïmedene|31.206|-7.861
Sidi Smail|32.825|-8.511
Saidia|35.082|-2.229
Imlili|22.656|-15.607
Zaouiat Cheikh|32.644|-5.918
Akhfennir|28.095|-12.052
Oulad Tayeb|33.946|-4.995
Zoumi|34.803|-5.345
Zinat|35.43|-5.4
Saddina|35.614|-5.452
Touama|31.535|-7.493
Tiztoutine|34.972|-3.153
Tizguine|31.228|-8.316
Tit Mellil|33.558|-7.486
Tissa|34.288|-4.664
Tiout|30.389|-8.696
Tiouli|34.367|-1.837
Timoulilt|32.204|-6.467
Timezgana|34.58|-4.73
Timezgadiouine|30.884|-9.045
Tilmi|31.818|-5.768
Tifni|31.628|-6.941
Telouet|31.289|-7.238
Tazouta|33.67|-4.634
Taznakht|30.578|-7.203
Tazemmourt|30.409|-8.829
Tazarine|33.883|-4.186
Tata|29.744|-7.973
Tarsouat|29.582|-9.027
Teroual|34.675|-5.273
Taounza|32.094|-6.606
Taouloukoult|31.222|-9.079
Taouima|35.13|-2.928
Tanalt|29.775|-9.168
Tamorot|34.936|-4.779
Tamanar|31.001|-9.678
Talzemt|33.59|-4.19
Talmest|31.81|-9.33
Taliouine|30.529|-7.913
Tadrart|30.775|-9.46
Tabouda|34.719|-5.14
Tabia|32.03|-6.8
Tabant|31.653|-6.41
Senada|35.075|-4.216
Skoura|31.063|-6.553
Sidi Yahya Ou Saad|32.68|-5.577
Sidi Redouane|34.687|-5.445
Sidi Rahhal|31.65|-7.473
Sidi Moussa|32.272|-7.201
Sidi Lamine|32.908|-6.051
Sidi Jaber|32.39|-6.421
Sidi Harazem|34.027|-4.883
Sidi Bousber|34.563|-5.362
Sidi Bou Othmane|31.902|-7.942
Sidi Amar|32.95|-5.832
Sidi Abdallah|32.535|-7.832
Selouane|35.073|-2.942
Rouadi|35.141|-4.136
Rislane|34.77|-2.46
Ghouazi|34.477|-5.302
Reggada|29.58|-9.701
Ratba|34.778|-4.94
Ourtzagh|34.535|-4.969
Oulad Daoud|34.404|-4.693
Oulad Ayad|32.2|-6.8
Ouijjane|29.628|-9.54
Oued Laou|35.448|-5.096
Oued Amlil|34.2|-4.28
Moulay Yacoub|34.088|-5.182
Moulay Brahim|31.288|-7.968
Moulay Bouchta|34.489|-5.13
Moulay Abdallah|33.197|-8.588
Missour|33.049|-3.989
Mediouna|33.452|-7.52
M'diq|35.683|-5.329
Matmata|34.099|-4.552
Madagh|35.01|-2.337
Lalla Mimouna|34.846|-6.066
Kerrouchen|32.796|-5.319
Kariat Arkmane|35.107|-2.747
Karia Ba Mohamed|34.371|-5.214
Jorf|31.494|-4.406
Itzer|32.878|-5.051
Isseksi|32.23|-6.277
Inezgane|30.355|-9.536||إنزكان
Imider|31.373|-5.794
Imilchil|32.153|-5.625
Iguidi|30.838|-7.903
Hassi Berkane|34.839|-2.867
Zerkten|31.445|-7.392
Had Kourt|34.616|-5.74
Oulad Frej|32.96|-8.227
Guisser|32.766|-7.498
Goulmima|31.692|-4.953
Galaz|34.544|-4.804
Fifi|34.949|-5.248
Fezna|31.529|-4.456
Ezzhiliga|33.3|-6.53
El Ksiba|32.573|-6.019
Ouaoula|31.87|-6.75
Derdara|35.11|-5.29
Demnate|31.734|-7.005
Debdou|33.982|-3.043
Riah|33.151|-7.375
Dar Ould Zidouh|32.312|-6.905
Dar Bouazza|33.515|-7.817
Dar Chaoui|35.538|-5.717
Chichaoua|31.544|-8.763
Bzou|32.092|-7.048
Brikcha|34.967|-5.573
Bouskoura|33.45|-7.652||بوسكورة
Boumia|32.724|-5.103
Boulemane|33.364|-4.729
Boulaouane|32.86|-8.056
Boudinar|35.156|-3.624
Bouabout|31.266|-9.179
Bigoudine|30.724|-9.211
Bhalil|33.852|-4.872
Bab Taza|35.062|-5.198
Azilal|31.962|-6.571
Azgour|31.138|-8.315
Assoul|31.953|-5.208
Assads|30.23|-8.86
Argana|30.782|-9.12
Arbaoua|34.902|-5.949
Arazane|30.503|-8.606
Aourir|30.492|-9.636
Aoulouz|30.673|-8.181
Aoufous|31.68|-4.17
Amouguer|32.275|-4.935
Amizmiz|31.217|-8.232
Amerzgane|31.044|-7.21
Amersid|32.75|-4.471
Amalou|30.192|-8.749
Alnif|31.114|-5.172
Almis Marmoucha|33.32|-4.18
Aknoul|34.654|-3.868
Ajdir|34.743|-3.976
Anergui|32.069|-5.94
Aguelmous|33.161|-5.846
Agdz|30.694|-6.446
Agadir Melloul|30.225|-7.796
Adassil|31.108|-8.491
Adar|30.141|-8.372
Abadou|31.579|-7.313
Mellila|33.38|-7.14
Tidili Mesfioua|31.466|-7.612
Tamri|30.696|-9.83
Smimou|31.21|-9.709
Tizgane|35.412|-5.068
Bouarouss|34.36|-4.81
Azla|35.553|-5.245
Boukhalef|35.733|-5.9
Sidi Abdallah Ghiat|31.523|-7.833
Zawit Al Bour|30.675|-8.174
Aït Melloul|30.334|-9.497||أيت ملول
Kelaat Sraghna|32.053|-7.408||قلعة السراغنة
Ben Guerir|32.236|-7.954||ابن جرير
Benslimane|33.612|-7.121
Aïn Harrouda|33.637|-7.448
Bir Jdid|33.373|-7.998
Had Soualem|33.424|-7.851
Biougra|30.214|-9.371
Guerguerat|21.43|-16.96
Boujdour|26.126|-14.485
Jorf Lasfar|33.105|-8.637
Ksar Sghir|35.842|-5.559
Londres|51.509|-0.126|GB|London
Abidjan|5.354|-4.002|CI
Berlin|52.524|13.411|DE
Madrid|40.416|-3.703|ES
Dakar|14.694|-17.444|SN
Rome|41.892|12.511|IT|Rome
Paris|48.853|2.349|FR
Alger|36.732|3.087|DZ|Algiers
Camayenne|9.535|-13.688|GN
Conakry|9.538|-13.677|GN
Hambourg|53.551|9.993|DE|Hamburg
Barcelone|41.389|2.159|ES|Barcelona
Bamako|12.65|-8|ML
Munich|48.137|11.575|DE|Munich
Milan|45.464|9.19|IT|Milan
Tripoli|32.887|13.187|LY|Tripoli
Ouagadougou|12.366|-1.534|BF
Bruxelles|50.85|4.349|BE|Brussels
Birmingham|52.481|-1.9|GB
Cologne|50.933|6.95|DE|Köln
Naples|40.852|14.268|IT|Naples
Abobo|5.416|-4.016|CI
Pikine|14.765|-17.391|SN
Turin|45.07|7.687|IT|Turin
Liverpool|53.411|-2.978|GB
Valence (Espagne)|39.47|-0.377|ES|Valencia
Marseille|43.297|5.381|FR
Boumerdas|36.766|3.477|DZ
Niamey|13.514|2.11|NE
Amsterdam|52.374|4.89|NL
Nottingham|52.954|-1.15|GB
Séville|37.383|-5.973|ES|Sevilla
Tunis|36.819|10.166|TN|Tunis
Sheffield|53.383|-1.466|GB
Saragosse|41.656|-0.877|ES|Zaragoza
Nouakchott|18.086|-15.979|MR
Benghazi|32.115|20.069|LY
Francfort|50.116|8.684|DE|Frankfurt am Main
Palermo|38.132|13.336|IT
Oran|35.699|-0.636|DZ
Tébessa|35.404|8.124|DZ
Bristol|51.455|-2.597|GB
Rotterdam|51.922|4.479|NL
Essen|51.457|7.012|DE
Glasgow|55.865|-4.258|GB
Stuttgart|48.782|9.177|DE
Dortmund|51.515|7.466|DE
Gênes|44.405|8.944|IT|Genoa
Düsseldorf|51.222|6.776|DE
Malaga|36.72|-4.42|ES|Málaga
Bouaké|7.694|-5.03|CI
Bremen|53.076|8.807|DE
Touba|14.85|-15.883|SN
Lisbonne|38.717|-9.133|PT|Lisbon
Hannover|52.371|9.733|DE
Leicester|52.639|-1.132|GB
Leipzig|51.34|12.371|DE
Duisburg|51.432|6.765|DE
Nürnberg|49.454|11.078|DE
Dresden|51.051|13.738|DE
La Haye|52.077|4.299|NL|The Hague
Lyon|45.748|4.847|FR
Antwerpen|51.22|4.4|BE
Constantine|36.365|6.615|DZ
Murcia|37.987|-1.13|ES
Toulouse|43.604|1.444|FR
Palma|39.569|2.65|ES
Mişrātah|32.375|15.093|LY
Las Palmas de Gran Canaria|28.1|-15.413|ES
Bologna|44.494|11.339|IT
Bilbao|43.263|-2.925|ES
Florence|43.779|11.246|IT
Zurich|47.367|8.55|CH|Zürich
Nice|43.703|7.266|FR
Alicante|38.345|-0.481|ES
Cordoue|37.892|-4.773|ES|Córdoba
Thiès|14.789|-16.926|SN
Valladolid|41.655|-4.724|ES
Biskra|34.85|5.728|DZ
Vigo|42.233|-8.723|ES
Utrecht|52.091|5.122|NL
Sétif|36.191|5.414|DZ
Batna|35.556|6.174|DZ
Gijón|43.536|-5.662|ES
Sfax|34.741|10.76|TN
Nantes|47.217|-1.553|FR
Bab Ezzouar|36.726|3.183|DZ
Strasbourg|48.584|7.746|FR
Thiès Nones|14.783|-16.967|SN
Porto|41.15|-8.611|PT
Montpellier|43.611|3.877|FR
A Coruña|43.371|-8.396|ES
Gasteiz / Vitoria|42.85|-2.673|ES
Granada|37.188|-3.607|ES
Bordeaux|44.84|-0.581|FR
Gand|51.05|3.717|BE|Gent
Elche|38.262|-0.701|ES
Lille|50.633|3.059|FR
Oviedo|43.36|-5.845|ES
Santa Cruz de Tenerife|28.468|-16.255|ES
Badalona|41.45|2.247|ES
Cartagena|37.605|-0.986|ES
Terrassa|41.567|2.017|ES
Eindhoven|51.441|5.478|NL
Rennes|48.112|-1.674|FR
Jerez de la Frontera|36.686|-6.136|ES
Sabadell|41.543|2.109|ES
Móstoles|40.322|-3.865|ES
Alcalá de Henares|40.482|-3.36|ES
Charleroi|50.411|4.444|BE
Pamplona|42.817|-1.643|ES
Fuenlabrada|40.284|-3.794|ES
Reims|49.265|4.029|FR
Almería|36.838|-2.46|ES
Leganés|40.327|-3.764|ES
Le Havre|49.494|0.108|FR
Donostia / San Sebastián|43.313|-1.975|ES
Genève|46.202|6.146|CH
Cergy-Pontoise|49.039|2.078|FR
Santander|43.465|-3.804|ES
Liège|50.634|5.567|BE
Castelló de la Plana|39.986|-0.049|ES
Burgos|42.341|-3.702|ES
Amadora|38.754|-9.231|PT
Saint-Étienne|45.434|4.39|FR
Saint-Louis|16.018|-16.49|SN
Kaolack|14.152|-16.073|SN
Albacete|38.994|-1.856|ES
Toulon|43.124|5.928|FR
Angers|47.474|-0.548|FR
Alcorcón|40.346|-3.825|ES
Getafe|40.306|-3.733|ES
Basel|47.558|7.573|CH
Ziguinchor|12.568|-16.273|SN
Grenoble|45.179|5.715|FR
Salamanca|40.969|-5.664|ES
Logroño|42.467|-2.45|ES
La Laguna|28.485|-16.32|ES
Dijon|47.317|5.017|FR
Nîmes|43.834|4.36|FR
Aix-en-Provence|43.528|5.45|FR
Saint-Quentin-en-Yvelines|48.772|2.019|FR
Brest|48.39|-4.486|FR
Le Mans|48|0.205|FR
Amiens|49.9|2.3|FR
Tours|47.395|0.704|FR
Limoges|45.834|1.248|FR
Braga|41.55|-8.42|PT
Setúbal|38.524|-8.888|PT
Nouadhibou|20.942|-17.038|MR
Algésiras|36.128|-5.45|ES
Tarifa|36.014|-5.606|ES
Perpignan|42.69|2.9|FR
Huelva|37.26|-6.94|ES
Cadix|36.527|-6.288|ES
Sète|43.405|3.695|FR`
export const PORTS = `Port Tanger Med|35.885|-5.505||ميناء طنجة المتوسط tangier
Port de Casablanca|33.606|-7.606||ميناء الدار البيضاء
Port de Tanger Ville|35.79|-5.805||ميناء طنجة المدينة
Port d'Agadir|30.422|-9.638||ميناء أكادير
Port de Jorf Lasfar|33.125|-8.632||ميناء الجرف الأصفر
Port de Mohammedia|33.713|-7.397||ميناء المحمدية
Port de Nador (Beni Ensar)|35.275|-2.93||ميناء الناظور بني انصار
Port de Nador West Med|35.27|-3.12||ميناء الناظور غرب المتوسط
Port de Safi|32.305|-9.248||ميناء آسفي
Port d'El Jadida|33.262|-8.502||ميناء الجديدة
Port d'Al Hoceïma|35.247|-3.922||ميناء الحسيمة
Port de Larache|35.2|-6.148||ميناء العرائش
Port d'Essaouira|31.508|-9.774||ميناء الصويرة
Port de Sidi Ifni|29.363|-10.198||ميناء سيدي إفني
Port de Tan-Tan|28.493|-11.337||ميناء طانطان
Port de Laâyoune|27.09|-13.43||ميناء العيون
Port de Boujdour|26.125|-14.503||ميناء بوجدور
Port de Dakhla|23.682|-15.93||ميناء الداخلة
Port d'Algésiras|36.133|-5.435|ES|algeciras
Port de Tarifa|36.007|-5.606|ES
Port de Motril|36.72|-3.524|ES
Port d'Almería|36.83|-2.474|ES|almeria
Port de Malaga|36.708|-4.413|ES
Port de Valence|39.445|-0.317|ES|valencia
Port de Barcelone|41.345|2.155|ES|barcelona
Port de Sète|43.4|3.7|FR
Port de Marseille-Fos|43.31|5.363|FR|marseille
Port de Gênes|44.405|8.91|IT|genova`
export const AIRPORTS = `Aéroport Casablanca Mohammed V|33.367|-7.587||CMN مطار محمد الخامس
Aéroport Marrakech Ménara|31.602|-8.027||RAK مراكش المنارة
Aéroport Agadir Al Massira|30.329|-9.411||AGA أكادير المسيرة
Aéroport Tanger Ibn Battouta|35.726|-5.913||TNG طنجة ابن بطوطة
Aéroport Fès Saïss|33.931|-4.982||FEZ فاس سايس
Aéroport Rabat-Salé|34.036|-6.749||RBA الرباط سلا
Aéroport Nador Al Aroui|34.993|-3.026||NDR الناظور العروي
Aéroport Oujda Angad|34.783|-1.933||OUD وجدة أنكاد
Aéroport Essaouira Mogador|31.398|-9.682||ESU الصويرة
Aéroport Ouarzazate|30.917|-6.917||OZZ ورزازات
Aéroport Errachidia Moulay Ali Cherif|31.947|-4.4||ERH الرشيدية
Aéroport Tétouan Sania R'mel|35.591|-5.33||TTU تطوان
Aéroport Al Hoceïma Cherif Al Idrissi|35.18|-3.837||AHU الحسيمة
Aéroport Laâyoune Hassan Ier|27.133|-13.217||EUN العيون
Aéroport Dakhla|23.715|-15.929||VIL الداخلة
Aéroport Guelmim|29.017|-10.067||GLN كلميم
Aéroport Béni Mellal|32.396|-6.327||BEM بني ملال
Aéroport Zagora|30.267|-5.852||OZG زاكورة
Aéroport Tan-Tan Plage Blanche|28.45|-11.083||TTA طانطان`
