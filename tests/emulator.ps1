$ErrorActionPreference='Stop'
Set-Location "$PSScriptRoot/.."
$env:ANDROID_HOME=(Resolve-Path .tools).Path
$env:ANDROID_SDK_ROOT=$env:ANDROID_HOME
$env:ANDROID_AVD_HOME="$env:ANDROID_HOME/avd"
$env:ANDROID_EMULATOR_HOME="$env:ANDROID_HOME/emu-home"
New-Item -Type Directory -Force ".tools/avd/Daymark.avd",".tools/emu-home" | Out-Null
@"
avd.ini.encoding=UTF-8
path=$env:ANDROID_AVD_HOME/Daymark.avd
target=android-35
"@ | Set-Content .tools/avd/Daymark.ini -Encoding ascii
@"
AvdId=Daymark
abi.type=x86_64
avd.ini.displayname=Daymark
hw.cpu.arch=x86_64
hw.cpu.ncore=2
hw.ramSize=1536
hw.lcd.width=720
hw.lcd.height=1560
hw.lcd.density=300
hw.gpu.enabled=yes
hw.gpu.mode=swiftshader_indirect
hw.keyboard=yes
hw.audioInput=no
hw.camera.back=none
hw.camera.front=none
image.sysdir.1=system-images/android-35/default/x86_64/
tag.id=default
disk.dataPartition.size=2G
vm.heapSize=192
"@ | Set-Content .tools/avd/Daymark.avd/config.ini -Encoding ascii
.tools/emulator/emulator.exe -avd Daymark -no-window -no-audio -no-boot-anim -no-snapshot -partition-size 2047 -memory 1536 -cores 2 -gpu off -feature -Vulkan -show-kernel -port 5582 -no-metrics



