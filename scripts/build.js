// Builds Browser553-win32-x64/Browser553.exe in dist, or in another folder: node scripts/build.js D:/somewhere
const path = require('path'), root = path.join(__dirname, '..'), to = path.resolve(process.argv[2] || path.join(root, 'dist'));
(async () => {
  const { packager } = await import('@electron/packager'), { flipFuses, FuseVersion, FuseV1Options } = await import('@electron/fuses');
  const [out] = await packager({
    dir: root, out: to, tmpdir: false, name: 'Browser553', platform: 'win32', arch: 'x64', overwrite: true, asar: { unpack: '**/*.{node,dll}' }, prune: true, icon: path.join(root, 'build/icon.ico'),
    // Only the browser itself goes in, whatever else lies in this folder.
    ignore: (f) => !!f && (!/^\/(src|ui|extensions|node_modules|package\.json|LICENSE|THIRD-PARTY\.md)($|\/)/.test(f) || /\.map$|\.d\.ts$|(?<!THIRD-PARTY)\.md$/.test(f) || /prebuilds[\\/](darwin|linux|android|win32-(ia32|arm))/.test(f) || /onnxruntime-node[\\/](script|bin[\\/].*(linux|darwin|win32[\\/]arm64|DirectML|dxcompiler))/.test(f) || /^\/node_modules\/(electron|@electron\/packager|@electron\/fuses|\.bin|\.cache)($|\/)/.test(f)),
    win32metadata: { CompanyName: 'Browser553', FileDescription: 'Browser553', ProductName: 'Browser553' },
  });
  // Close doors a browser does not need, and encrypt cookies on disk.
  await flipFuses(path.join(out, 'Browser553.exe'), { version: FuseVersion.V1, [FuseV1Options.RunAsNode]: false, [FuseV1Options.EnableCookieEncryption]: true, [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false, [FuseV1Options.EnableNodeCliInspectArguments]: false, [FuseV1Options.OnlyLoadAppFromAsar]: true });
  console.log('Built', out);
})().catch((e) => { console.error(e); process.exit(1); });
