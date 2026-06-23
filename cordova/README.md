# Cordova Integration

This directory contains the Cordova host project for packaging the Angular app for mobile.

## First-time setup

1. Build Angular web assets:

   npm run build

2. Copy build output into Cordova web root:

   rm -rf cordova/www/*
   cp -r dist/note-scanner-app/browser/* cordova/www/

3. Add platforms as needed:

   cd cordova
   npx cordova platform add android
   npx cordova platform add ios

4. Run on device or emulator:

   npx cordova run android
