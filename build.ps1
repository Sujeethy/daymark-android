param(
    [ValidateSet('Tracker','Shield')][string]$Edition='Tracker',
    [string]$PersonalPlan,
    [string]$Jdk="C:/Program Files/Java/jdk-17",
    [string]$Tools="$PSScriptRoot/.tools/android-15",
    [string]$Platform="$PSScriptRoot/.tools/android-35/android.jar"
)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
function Invoke-BuildStep($exe) {
    & $exe @args
    if ($LASTEXITCODE -ne 0) { throw "Build step failed ($exe)" }
}
$work = "build/" + [guid]::NewGuid().ToString('N').Substring(0,8)
New-Item -Type Directory -Force "$work/classes","$work/dex","dist",".tools" | Out-Null
$apk="dist/Daymark-$Edition.apk"
$resources='res'
$assets='assets'
$manifest='AndroidManifest.xml'
$sources=@('src/Main.java','src/Countdown.java','src/Plan.java','src/Reminders.java')
if($Edition -eq 'Tracker'){
    $manifest='tracker/AndroidManifest.xml'
    $resources="$work/res"
    $assets="$work/assets"
    New-Item -Type Directory -Force "$resources/values",$assets | Out-Null
    Copy-Item res/drawable $resources -Recurse
    Copy-Item res/values/config.xml "$resources/values/"
    Copy-Item -Path assets/* -Destination $assets
    Copy-Item -LiteralPath tracker/mode.js -Destination "$assets/mode.js" -Force
    $sources+='tracker/Edition.java'
}else{
    $sources+=@('src/Edition.java','src/Shield.java')
}
if($PersonalPlan){
    if($Edition -eq 'Shield'){
        $assets="$work/assets"
        New-Item -Type Directory -Force $assets | Out-Null
        Copy-Item -Path assets/* -Destination $assets
    }
    New-Item -Type Directory -Force dist/Personal | Out-Null
    $apk="dist/Personal/Daymark-$Edition-Personal.apk"
    Copy-Item -LiteralPath $PersonalPlan -Destination "$assets/personal.json"
}elseif(Test-Path "$assets/personal.json"){
    throw "Private plan found in public assets."
}
Invoke-BuildStep "$Tools/aapt2.exe" compile --dir $resources -o "$work/res.zip"
Invoke-BuildStep "$Tools/aapt2.exe" link -I $Platform --manifest $manifest -A $assets --java $work -o "$work/base.apk" "$work/res.zip"
$sources += (Get-ChildItem -Path $work -Filter R.java -Recurse).FullName
Invoke-BuildStep "$Jdk/bin/javac.exe" -J-Xmx512m -encoding UTF-8 --release 8 -cp $Platform -d "$work/classes" @sources
Invoke-BuildStep "$Jdk/bin/jar.exe" cf "$work/code.jar" -C "$work/classes" .
Invoke-BuildStep "$Jdk/bin/java.exe" -Xmx512m -cp "$Tools/lib/d8.jar" com.android.tools.r8.D8 --release --lib $Platform --min-api 28 --output "$work/dex" "$work/code.jar"
Invoke-BuildStep "$Jdk/bin/jar.exe" uf "$work/base.apk" -C "$work/dex" classes.dex
Invoke-BuildStep "$Tools/zipalign.exe" -f 4 "$work/base.apk" "$work/aligned.apk"
$key=".tools/daymark.p12"
$pass=".tools/daymark.pass"
if(!(Test-Path $key)){
    [IO.File]::WriteAllText("$PSScriptRoot/$pass",[guid]::NewGuid().ToString('N'))
    Invoke-BuildStep "$Jdk/bin/keytool.exe" -genkeypair -storetype PKCS12 -keystore $key '-storepass:file' $pass -alias daymark -keyalg RSA -keysize 3072 -validity 10000 -dname "CN=Daymark Local"
}
Invoke-BuildStep "$Jdk/bin/java.exe" -Xmx512m -jar "$Tools/lib/apksigner.jar" sign --ks $key --ks-pass "file:$pass" --out $apk "$work/aligned.apk"
Invoke-BuildStep "$Jdk/bin/java.exe" -Xmx512m -jar "$Tools/lib/apksigner.jar" verify --verbose --print-certs $apk
Get-FileHash $apk
