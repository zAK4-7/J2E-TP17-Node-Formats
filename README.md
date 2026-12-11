# J2E-TP17 — Comparer JSON, XML et Protobuf avec Node.js

TP 17 du cours *Architecture Microservices* — sérialiser **les mêmes données** en JSON, XML et Protobuf, puis comparer **taille** et **temps** d'encodage/décodage.

## Stack

`Node.js 18+` · `protobufjs` (encodage Protobuf sans compilation externe) · `xml-js` (JSON ⇄ XML)

## Lancer

```bash
npm install
npm start
```

Trois fichiers sont produits : `data.json`, `data.xml`, `data.pb`.

## Contrat Protobuf (`employee.proto`)

```proto
syntax = "proto3";

message Employee {
  int32 id = 1;
  string name = 2;
  int32 salary = 3;
}

message Employees {
  repeated Employee employee = 1;
}
```

- `id = 1`, `name = 2`, `salary = 3` sont les **numéros de champ** utilisés dans le binaire (pas l'ordre).
- `repeated` déclare un tableau d'employés.

## Résultat réel (3 employés)

```
Format   | File      | Size (bytes) | Encode (ms) | Decode (ms)
---------|-----------|--------------|-------------|------------
JSON     | data.json |          237 |      0.0275 |      0.0188
XML      | data.xml  |          296 |      0.4848 |      1.6039
Protobuf | data.pb   |           41 |      1.9795 |      0.3444

Size ratios compared to Protobuf:
  JSON : x5.78
  XML  : x7.22

Round-trip: JSON 3, XML 3, Protobuf 3 employees
```

## Lecture des résultats

| Observation | Explication |
|---|---|
| Protobuf ≈ **41 octets**, 5,8× plus petit que JSON | pas de noms de champs dans le binaire : seulement numéro + valeur |
| XML le plus volumineux | balises ouvrantes et fermantes répétées |
| JSON le plus rapide à encoder | `JSON.stringify` est natif (C++ dans V8) |
| Protobuf plus lent à encoder ici | démarrage de la couche protobufjs sur un jeu minuscule |
| XML le plus lent à décoder | parsing SAX + construction d'objets |

Un binaire Protobuf lisible :

```
0A 0A 08 01 12 03 41 6C 69 18 A8 46 ...
      └ id=1   └ "Ali"        └ 9000 (varint)
```

## Structure du projet

```
J2E-TP17-Node-Formats/
├── package.json
├── employee.proto      contrat Protobuf
├── index.js            script principal (encodage + mesures + rapport)
├── data.json           produit
├── data.xml            produit
└── data.pb             produit
```

## Pièges rencontrés

1. **`data.xml` faisait 0 octet** — `xml-js` en mode `compact: false` renvoie un flux, pas une chaîne. La mesure stockait un objet non sérialisable. Le script vérifie désormais que le résultat n'est pas une promesse et refuse un fichier vide.
2. **`Text data outside of root node`** — le XML doit avoir **un seul élément racine**. La structure est `{ employees: { employee: [...] } }`, sinon `xml-js` produit un document invalide pour plusieurs `<employee>` au niveau racine.
3. **`lookupType('Employees')` en faute de frappe** — `Employee` au lieu de `Employees` lève immédiatement : c'est la garantie du contrat.

## Extension suggérée

Ajouter `gRPC` ou `avro` au comparatif, et mesurer sur 100 000 employés : l'écart de taille devient décisif sur le réseau.

Auteur : [zAK4-7](https://github.com/zAK4-7)