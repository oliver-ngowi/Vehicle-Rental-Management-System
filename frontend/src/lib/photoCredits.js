// Licences and authors of the vehicle photos in /public/cars (Wikimedia Commons).
// Shown on the /photo-credits page, as the CC BY / CC BY-SA licences require.
const PHOTO_CREDITS = [
  {
    "slug": "suzuki-swift",
    "model": "Suzuki Swift",
    "file": "Suzuki Swift (2024) hybrid DSC 6076.jpg",
    "author": "Alexander-93",
    "license": "CC BY-SA 4.0",
    "source": "https://commons.wikimedia.org/wiki/File:Suzuki_Swift_(2024)_hybrid_DSC_6076.jpg"
  },
  {
    "slug": "volkswagen-polo",
    "model": "Volkswagen Polo",
    "file": "VW Polo beats (VI) – f 03032019.jpg",
    "author": "© M 93",
    "license": "CC BY-SA 3.0 de",
    "source": "https://commons.wikimedia.org/wiki/File:VW_Polo_beats_(VI)_%E2%80%93_f_03032019.jpg"
  },
  {
    "slug": "hyundai-elantra",
    "model": "Hyundai Elantra",
    "file": "2023 Hyundai Elantra Limited in Silver, front left, 04-04-2026.jpg",
    "author": "Cutlass",
    "license": "CC0",
    "source": "https://commons.wikimedia.org/wiki/File:2023_Hyundai_Elantra_Limited_in_Silver,_front_left,_04-04-2026.jpg"
  },
  {
    "slug": "toyota-corolla",
    "model": "Toyota Corolla",
    "file": "Toyota Corolla Hybrid (E210) IMG 4338.jpg",
    "author": "Alexander Migl",
    "license": "CC BY-SA 4.0",
    "source": "https://commons.wikimedia.org/wiki/File:Toyota_Corolla_Hybrid_(E210)_IMG_4338.jpg"
  },
  {
    "slug": "mazda-6",
    "model": "Mazda6",
    "file": "2018 Mazda6 Sport NAV+ Diesel 2.2 Front.jpg",
    "author": "Vauxford",
    "license": "CC BY-SA 4.0",
    "source": "https://commons.wikimedia.org/wiki/File:2018_Mazda6_Sport_NAV%2B_Diesel_2.2_Front.jpg"
  },
  {
    "slug": "honda-accord",
    "model": "Honda Accord",
    "file": "2023 Honda Accord LX, front left, 07-13-2023.jpg",
    "author": "MercurySable99",
    "license": "CC BY-SA 4.0",
    "source": "https://commons.wikimedia.org/wiki/File:2023_Honda_Accord_LX,_front_left,_07-13-2023.jpg"
  },
  {
    "slug": "subaru-forester",
    "model": "Subaru Forester",
    "file": "Subaru Forester (SL) e-BOXER DSC 8811.jpg",
    "author": "Alexander Migl",
    "license": "CC BY-SA 4.0",
    "source": "https://commons.wikimedia.org/wiki/File:Subaru_Forester_(SL)_e-BOXER_DSC_8811.jpg"
  },
  {
    "slug": "nissan-x-trail",
    "model": "Nissan X-Trail",
    "file": "2023 Nissan X-Trail Ti front.jpg",
    "author": "LuvsMG481",
    "license": "CC BY-SA 4.0",
    "source": "https://commons.wikimedia.org/wiki/File:2023_Nissan_X-Trail_Ti_front.jpg"
  },
  {
    "slug": "isuzu-d-max",
    "model": "Isuzu D-Max",
    "file": "Isuzu D-Max (third generation) autoMOBIL Tübingen 2025 DSC 2758.jpg",
    "author": "Alexander Migl",
    "license": "CC BY-SA 4.0",
    "source": "https://commons.wikimedia.org/wiki/File:Isuzu_D-Max_(third_generation)_autoMOBIL_T%C3%BCbingen_2025_DSC_2758.jpg"
  },
  {
    "slug": "toyota-rav4",
    "model": "Toyota RAV4",
    "file": "2024 Toyota RAV4 Prime XSE Premium in Silver Sky with Midnight Black roof, front left.jpg",
    "author": "Mr.choppers",
    "license": "CC BY-SA 4.0",
    "source": "https://commons.wikimedia.org/wiki/File:2024_Toyota_RAV4_Prime_XSE_Premium_in_Silver_Sky_with_Midnight_Black_roof,_front_left.jpg"
  },
  {
    "slug": "toyota-hilux",
    "model": "Toyota Hilux",
    "file": "2016 Toyota HiLux Invincible D-4D 4WD 2.4 Front.jpg",
    "author": "Vauxford",
    "license": "CC BY-SA 4.0",
    "source": "https://commons.wikimedia.org/wiki/File:2016_Toyota_HiLux_Invincible_D-4D_4WD_2.4_Front.jpg"
  },
  {
    "slug": "ford-ranger",
    "model": "Ford Ranger",
    "file": "Ford Ranger (T6, P703) Wildtrak IMG 7320.jpg",
    "author": "Alexander-93",
    "license": "CC BY-SA 4.0",
    "source": "https://commons.wikimedia.org/wiki/File:Ford_Ranger_(T6,_P703)_Wildtrak_IMG_7320.jpg"
  },
  {
    "slug": "nissan-nv350",
    "model": "Nissan NV350 Caravan",
    "file": "Nissan NV350 Caravan VR2E26.jpg",
    "author": "Ypy31",
    "license": "CC0",
    "source": "https://commons.wikimedia.org/wiki/File:Nissan_NV350_Caravan_VR2E26.jpg"
  },
  {
    "slug": "toyota-hiace",
    "model": "Toyota HiAce",
    "file": "2020 Toyota HiAce (front).jpg",
    "author": "User3204",
    "license": "CC BY 4.0",
    "source": "https://commons.wikimedia.org/wiki/File:2020_Toyota_HiAce_(front).jpg"
  },
  {
    "slug": "toyota-land-cruiser-prado",
    "model": "Toyota Land Cruiser Prado",
    "file": "2024 Toyota Land Cruiser 250 VX in Platinum White Pearl Mica, front left.jpg",
    "author": "Mr.choppers",
    "license": "CC BY-SA 4.0",
    "source": "https://commons.wikimedia.org/wiki/File:2024_Toyota_Land_Cruiser_250_VX_in_Platinum_White_Pearl_Mica,_front_left.jpg"
  },
  {
    "slug": "bmw-5-series",
    "model": "BMW 5 Series",
    "file": "BMW G60 520i 1X7A2443.jpg",
    "author": "Alexander-93",
    "license": "CC BY-SA 4.0",
    "source": "https://commons.wikimedia.org/wiki/File:BMW_G60_520i_1X7A2443.jpg"
  },
  {
    "slug": "mercedes-benz-e-class",
    "model": "Mercedes-Benz E-Class",
    "file": "Mercedes-Benz W214 1X7A1841.jpg",
    "author": "Alexander-93",
    "license": "CC BY-SA 4.0",
    "source": "https://commons.wikimedia.org/wiki/File:Mercedes-Benz_W214_1X7A1841.jpg"
  }
];

export default PHOTO_CREDITS;
