# maps — versão mobile (Expo)

Mesmo mapa da versão web, em React Native: bairros de Manaus coloridos,
somente a cidade visível, acompanhamento em tempo real e simulação de trajeto.

## Rodar

```bash
npm install
npx expo start
```

Escaneie o QR code com o app **Expo Go** (Android/iOS) ou aperte `a`/`i`
para abrir no emulador.

- Mapa: `react-native-maps` com tiles do OpenStreetMap (sem API key)
- Localização: `expo-location` (`watchPositionAsync`)
- Dados e lógica (`lib/`, `data/`) são os mesmos da versão web
