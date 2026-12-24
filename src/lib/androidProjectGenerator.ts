/**
 * Pure TypeScript ZIP builder (STORE method, CRC32) + complete ready-to-build
 * native Android Kotlin project using Camera2 concurrent multi-camera APIs
 * (CameraManager.getConcurrentCameraIds()) so both front and back cameras run
 * simultaneously at native speed.
 */

interface ZipFileEntry {
  path: string;
  content: string;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function createZipBlob(files: ZipFileEntry[]): Blob {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.path);
    const dataBytes = encoder.encode(file.content);
    const crc = crc32(dataBytes);

    // Local file header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // local signature
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0, true); // flags
    lv.setUint16(8, 0, true); // compression: STORE
    lv.setUint16(10, 0, true); // mod time
    lv.setUint16(12, 0x5421, true); // mod date
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true); // compressed size
    lv.setUint32(22, dataBytes.length, true); // uncompressed size
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true); // extra length
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    // Central directory header (46 bytes + filename)
    const cdHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cdHeader.buffer);
    cv.setUint32(0, 0x02014b50, true); // central signature
    cv.setUint16(4, 20, true); // version made by
    cv.setUint16(6, 20, true); // version needed
    cv.setUint16(8, 0, true); // flags
    cv.setUint16(10, 0, true); // compression: STORE
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true); // extra
    cv.setUint16(32, 0, true); // comment
    cv.setUint16(34, 0, true); // disk
    cv.setUint16(36, 0, true); // internal attrs
    cv.setUint32(38, 0, true); // external attrs
    cv.setUint32(42, offset, true); // local header offset
    cdHeader.set(nameBytes, 46);

    centralParts.push(cdHeader);
    offset += localHeader.length + dataBytes.length;
  }

  let cdSize = 0;
  for (const p of centralParts) cdSize += p.length;

  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const blobParts: BlobPart[] = [
    ...localParts.map((u) => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer),
    ...centralParts.map((u) => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer),
    end.buffer.slice(end.byteOffset, end.byteOffset + end.byteLength) as ArrayBuffer,
  ];

  return new Blob(blobParts, { type: 'application/zip' });
}

const ANDROID_FILES: ZipFileEntry[] = [
  {
    path: 'DualCam-Android/settings.gradle.kts',
    content: `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "DualCam"
include(":app")
`,
  },
  {
    path: 'DualCam-Android/build.gradle.kts',
    content: `plugins {
    id("com.android.application") version "8.5.2" apply false
    id("org.jetbrains.kotlin.android") version "1.9.24" apply false
}
`,
  },
  {
    path: 'DualCam-Android/gradle.properties',
    content: `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official
android.nonTransitiveRClass=true
`,
  },
  {
    path: 'DualCam-Android/app/build.gradle.kts',
    content: `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.dualcam.app"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.dualcam.app"
        minSdk = 30 // Android 11 required for Camera2 concurrentCameraIds
        targetSdk = 34
        versionCode = 1
        versionName = "1.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("com.google.android.material:material:1.12.0")
}
`,
  },
  {
    path: 'DualCam-Android/app/src/main/AndroidManifest.xml',
    content: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.CAMERA" />
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <uses-feature android:name="android.hardware.camera" android:required="true" />
    <uses-feature android:name="android.hardware.camera.concurrent" android:required="false" />

    <application
        android:allowBackup="true"
        android:label="@string/app_name"
        android:theme="@style/Theme.DualCam"
        android:supportsRtl="true">
        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:screenOrientation="portrait">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`,
  },
  {
    path: 'DualCam-Android/app/src/main/res/values/strings.xml',
    content: `<resources>
    <string name="app_name">DualCam</string>
</resources>
`,
  },
  {
    path: 'DualCam-Android/app/src/main/res/values/themes.xml',
    content: `<resources>
    <style name="Theme.DualCam" parent="Theme.Material3.Dark.NoActionBar">
        <item name="android:windowBackground">#0E0F11</item>
        <item name="android:statusBarColor">#0E0F11</item>
        <item name="android:navigationBarColor">#121417</item>
    </style>
</resources>
`,
  },
  {
    path: 'DualCam-Android/app/src/main/res/layout/activity_main.xml',
    content: `<?xml version="1.0" encoding="utf-8"?>
<FrameLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/rootContainer"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="#0E0F11">

    <!-- Main Split / Full camera stage -->
    <LinearLayout
        android:id="@+id/cameraStage"
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        android:orientation="vertical"
        android:paddingBottom="104dp">

        <FrameLayout
            android:id="@+id/backContainer"
            android:layout_width="match_parent"
            android:layout_height="0dp"
            android:layout_weight="1"
            android:background="#090A0C">
            <TextureView
                android:id="@+id/backPreview"
                android:layout_width="match_parent"
                android:layout_height="match_parent" />
        </FrameLayout>

        <View
            android:id="@+id/splitDivider"
            android:layout_width="match_parent"
            android:layout_height="4dp"
            android:background="#0E0F11" />

        <FrameLayout
            android:id="@+id/frontContainer"
            android:layout_width="match_parent"
            android:layout_height="0dp"
            android:layout_weight="1"
            android:background="#090A0C">
            <TextureView
                android:id="@+id/frontPreview"
                android:layout_width="match_parent"
                android:layout_height="match_parent" />
        </FrameLayout>
    </LinearLayout>

    <!-- Status readout -->
    <TextView
        android:id="@+id/statusText"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_gravity="top|start"
        android:layout_margin="16dp"
        android:background="#99000000"
        android:paddingHorizontal="12dp"
        android:paddingVertical="6dp"
        android:text="Starting dual cameras..."
        android:textColor="#F4F5F7"
        android:textSize="12sp" />

    <!-- Filter tint overlay -->
    <View
        android:id="@+id/filterOverlay"
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        android:clickable="false"
        android:focusable="false" />

    <!-- Bottom control dock -->
    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="104dp"
        android:layout_gravity="bottom"
        android:background="#121417"
        android:gravity="center"
        android:orientation="horizontal"
        android:paddingHorizontal="16dp">

        <Button
            android:id="@+id/btnFilter"
            android:layout_width="wrap_content"
            android:layout_height="46dp"
            android:text="Filter"
            android:textColor="#F4F5F7"
            android:backgroundTint="#1F2329" />

        <Button
            android:id="@+id/btnRecord"
            android:layout_width="76dp"
            android:layout_height="56dp"
            android:layout_marginHorizontal="18dp"
            android:text="REC"
            android:textStyle="bold"
            android:textColor="#FFFFFF"
            android:backgroundTint="#E53935" />

        <Button
            android:id="@+id/btnSwap"
            android:layout_width="wrap_content"
            android:layout_height="46dp"
            android:text="Swap"
            android:textColor="#F4F5F7"
            android:backgroundTint="#1F2329" />
    </LinearLayout>
</FrameLayout>
`,
  },
  {
    path: 'DualCam-Android/app/src/main/java/com/dualcam/app/MainActivity.kt',
    content: `package com.dualcam.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.ContentValues
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Paint
import android.graphics.SurfaceTexture
import android.hardware.camera2.*
import android.media.MediaRecorder
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.Handler
import android.os.HandlerThread
import android.os.ParcelFileDescriptor
import android.provider.MediaStore
import android.view.Surface
import android.view.TextureView
import android.view.View
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat

class MainActivity : AppCompatActivity() {

    private lateinit var cameraManager: CameraManager
    private lateinit var backPreview: TextureView
    private lateinit var frontPreview: TextureView
    private lateinit var backContainer: FrameLayout
    private lateinit var frontContainer: FrameLayout
    private lateinit var cameraStage: LinearLayout
    private lateinit var filterOverlay: View
    private lateinit var statusText: TextView
    private lateinit var btnRecord: Button
    private lateinit var btnSwap: Button
    private lateinit var btnFilter: Button

    private var backCamera: CameraDevice? = null
    private var frontCamera: CameraDevice? = null
    private var backSession: CameraCaptureSession? = null
    private var frontSession: CameraCaptureSession? = null

    private var bgThread: HandlerThread? = null
    private var bgHandler: Handler? = null

    private var swapped = false
    private var filterIndex = 0
    private var isRecording = false
    private var recorder: MediaRecorder? = null
    private var recordingPfd: ParcelFileDescriptor? = null

    private val filters = listOf(
        "Natural" to Color.TRANSPARENT,
        "Warm" to Color.argb(46, 245, 166, 72),
        "Cine Teal" to Color.argb(52, 24, 118, 138),
        "Noir" to Color.argb(120, 20, 20, 24),
        "Sepia" to Color.argb(64, 138, 96, 52),
        "Vapor" to Color.argb(50, 142, 74, 178)
    )

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { granted ->
        if (granted[Manifest.permission.CAMERA] == true) {
            tryOpenConcurrentCameras()
        } else {
            statusText.text = "Camera permission required"
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        cameraManager = getSystemService(Context.CAMERA_SERVICE) as CameraManager
        backPreview = findViewById(R.id.backPreview)
        frontPreview = findViewById(R.id.frontPreview)
        backContainer = findViewById(R.id.backContainer)
        frontContainer = findViewById(R.id.frontContainer)
        cameraStage = findViewById(R.id.cameraStage)
        filterOverlay = findViewById(R.id.filterOverlay)
        statusText = findViewById(R.id.statusText)
        btnRecord = findViewById(R.id.btnRecord)
        btnSwap = findViewById(R.id.btnSwap)
        btnFilter = findViewById(R.id.btnFilter)

        btnSwap.setOnClickListener { swapWithTransition() }
        btnFilter.setOnClickListener { cycleFilter() }
        btnRecord.setOnClickListener { toggleRecording() }
    }

    override fun onResume() {
        super.onResume()
        startBackgroundThread()
        val hasCam = ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) ==
            PackageManager.PERMISSION_GRANTED
        if (hasCam) {
            waitForTexturesAndOpen()
        } else {
            permissionLauncher.launch(arrayOf(Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO))
        }
    }

    override fun onPause() {
        stopRecordingIfActive()
        closeCameras()
        stopBackgroundThread()
        super.onPause()
    }

    private fun startBackgroundThread() {
        bgThread = HandlerThread("DualCamBG").also {
            it.start()
            bgHandler = Handler(it.looper)
        }
    }

    private fun stopBackgroundThread() {
        bgThread?.quitSafely()
        bgThread?.join()
        bgThread = null
        bgHandler = null
    }

    private fun waitForTexturesAndOpen() {
        if (backPreview.isAvailable && frontPreview.isAvailable) {
            tryOpenConcurrentCameras()
            return
        }
        val listener = object : TextureView.SurfaceTextureListener {
            override fun onSurfaceTextureAvailable(surface: SurfaceTexture, w: Int, h: Int) {
                if (backPreview.isAvailable && frontPreview.isAvailable) {
                    tryOpenConcurrentCameras()
                }
            }
            override fun onSurfaceTextureSizeChanged(s: SurfaceTexture, w: Int, h: Int) {}
            override fun onSurfaceTextureDestroyed(s: SurfaceTexture): Boolean = false
            override fun onSurfaceTextureUpdated(s: SurfaceTexture) {}
        }
        backPreview.surfaceTextureListener = listener
        frontPreview.surfaceTextureListener = listener
    }

    /**
     * Uses Android 11+ CameraManager.getConcurrentCameraIds() to open BOTH
     * rear and selfie cameras simultaneously at native hardware speed.
     */
    @SuppressLint("MissingPermission")
    private fun tryOpenConcurrentCameras() {
        val concurrentSets = cameraManager.concurrentCameraIds
        var chosenPair: Pair<String, String>? = null

        for (set in concurrentSets) {
            var backId: String? = null
            var frontId: String? = null
            for (id in set) {
                val facing = cameraManager.getCameraCharacteristics(id)
                    .get(CameraCharacteristics.LENS_FACING)
                if (facing == CameraCharacteristics.LENS_FACING_BACK && backId == null) backId = id
                if (facing == CameraCharacteristics.LENS_FACING_FRONT && frontId == null) frontId = id
            }
            if (backId != null && frontId != null) {
                chosenPair = backId to frontId
                break
            }
        }

        if (chosenPair == null) {
            statusText.text = "Device hardware does not expose concurrent front + back cameras"
            // Open back camera as fallback
            cameraManager.cameraIdList.firstOrNull()?.let { openCamera(it, isBack = true) }
            return
        }

        statusText.text = "Dual Live Active"
        openCamera(chosenPair.first, isBack = true)
        openCamera(chosenPair.second, isBack = false)
    }

    @SuppressLint("MissingPermission")
    private fun openCamera(cameraId: String, isBack: Boolean) {
        cameraManager.openCamera(cameraId, object : CameraDevice.StateCallback() {
            override fun onOpened(camera: CameraDevice) {
                if (isBack) {
                    backCamera = camera
                    startPreview(camera, backPreview, isBack = true)
                } else {
                    frontCamera = camera
                    startPreview(camera, frontPreview, isBack = false)
                }
            }
            override fun onDisconnected(camera: CameraDevice) {
                camera.close()
            }
            override fun onError(camera: CameraDevice, error: Int) {
                camera.close()
                runOnUiThread { statusText.text = "Camera error ($error)" }
            }
        }, bgHandler)
    }

    private fun startPreview(camera: CameraDevice, view: TextureView, isBack: Boolean) {
        val texture = view.surfaceTexture ?: return
        texture.setDefaultBufferSize(1280, 720)
        val surface = Surface(texture)
        val req = camera.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW).apply {
            addTarget(surface)
        }
        camera.createCaptureSession(listOf(surface), object : CameraCaptureSession.StateCallback() {
            override fun onConfigured(session: CameraCaptureSession) {
                if (isBack) backSession = session else frontSession = session
                session.setRepeatingRequest(req.build(), null, bgHandler)
            }
            override fun onConfigureFailed(session: CameraCaptureSession) {
                runOnUiThread { statusText.text = "Preview configure failed" }
            }
        }, bgHandler)
    }

    private fun swapWithTransition() {
        swapped = !swapped
        val offset = (backContainer.height + findViewById<View>(R.id.splitDivider).height).toFloat()
        if (swapped) {
            backContainer.animate().translationY(offset).setDuration(240).start()
            frontContainer.animate().translationY(-offset).setDuration(240).start()
        } else {
            backContainer.animate().translationY(0f).setDuration(240).start()
            frontContainer.animate().translationY(0f).setDuration(240).start()
        }
    }

    private fun cycleFilter() {
        filterIndex = (filterIndex + 1) % filters.size
        val (name, color) = filters[filterIndex]
        filterOverlay.setBackgroundColor(color)
        btnFilter.text = name
        val paint = Paint()
        if (name == "Noir") {
            val cm = ColorMatrix().apply { setSaturation(0f) }
            paint.colorFilter = ColorMatrixColorFilter(cm)
            backPreview.setLayerType(View.LAYER_TYPE_HARDWARE, paint)
            frontPreview.setLayerType(View.LAYER_TYPE_HARDWARE, paint)
        } else {
            backPreview.setLayerType(View.LAYER_TYPE_HARDWARE, null)
            frontPreview.setLayerType(View.LAYER_TYPE_HARDWARE, null)
        }
    }

    private fun toggleRecording() {
        if (isRecording) {
            stopRecordingIfActive()
            return
        }
        val values = ContentValues().apply {
            put(MediaStore.Video.Media.DISPLAY_NAME, "dualcam_\${System.currentTimeMillis()}.mp4")
            put(MediaStore.Video.Media.MIME_TYPE, "video/mp4")
            put(MediaStore.Video.Media.RELATIVE_PATH, Environment.DIRECTORY_MOVIES + "/DualCam")
        }
        val uri = contentResolver.insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, values)
        if (uri == null) {
            Toast.makeText(this, "Could not create video file", Toast.LENGTH_SHORT).show()
            return
        }
        try {
            val pfd = contentResolver.openFileDescriptor(uri, "w") ?: return
            val mr = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                MediaRecorder(this)
            } else {
                @Suppress("DEPRECATION")
                MediaRecorder()
            }
            mr.setAudioSource(MediaRecorder.AudioSource.MIC)
            mr.setVideoSource(MediaRecorder.VideoSource.SURFACE)
            mr.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            mr.setOutputFile(pfd.fileDescriptor)
            mr.setVideoEncoder(MediaRecorder.VideoEncoder.H264)
            mr.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            mr.setVideoSize(720, 1280)
            mr.setVideoFrameRate(30)
            mr.setVideoEncodingBitRate(6_000_000)
            mr.prepare()
            val surface = mr.surface
            mr.start()

            recorder = mr
            recordingPfd = pfd
            isRecording = true
            btnRecord.text = "STOP"
            statusText.text = "Recording dual session"

            // Continuously composite both live TextureViews onto the MediaRecorder Surface
            val composeThread = Thread {
                while (isRecording) {
                    try {
                        val canvas: Canvas = surface.lockCanvas(null)
                        canvas.drawColor(Color.BLACK)
                        val bBmp = backPreview.bitmap
                        val fBmp = frontPreview.bitmap
                        val halfH = canvas.height / 2
                        val topBmp = if (swapped) fBmp else bBmp
                        val botBmp = if (swapped) bBmp else fBmp
                        topBmp?.let {
                            val dst = android.graphics.Rect(0, 0, canvas.width, halfH)
                            canvas.drawBitmap(it, null, dst, null)
                        }
                        botBmp?.let {
                            val dst = android.graphics.Rect(0, halfH, canvas.width, canvas.height)
                            canvas.drawBitmap(it, null, dst, null)
                        }
                        val tint = filters[filterIndex].second
                        if (tint != Color.TRANSPARENT) {
                            canvas.drawColor(tint)
                        }
                        surface.unlockCanvasAndPost(canvas)
                        Thread.sleep(33)
                    } catch (_: Exception) {
                        break
                    }
                }
            }
            composeThread.start()
        } catch (e: Exception) {
            Toast.makeText(this, "Recording error: \${e.message}", Toast.LENGTH_SHORT).show()
        }
    }

    private fun stopRecordingIfActive() {
        if (!isRecording) return
        isRecording = false
        try {
            recorder?.stop()
        } catch (_: Exception) {}
        recorder?.release()
        recorder = null
        try {
            recordingPfd?.close()
        } catch (_: Exception) {}
        recordingPfd = null
        btnRecord.text = "REC"
        statusText.text = "Saved to Movies/DualCam"
    }

    private fun closeCameras() {
        backSession?.close()
        frontSession?.close()
        backCamera?.close()
        frontCamera?.close()
        backSession = null
        frontSession = null
        backCamera = null
        frontCamera = null
    }
}
`,
  },
  {
    path: 'DualCam-Android/.github/workflows/build-apk.yml',
    content: `name: Build DualCam APK

on:
  workflow_dispatch:
  push:
    branches: [ main, master ]

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: "17"
      - uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: "8.7"
      - name: Build Debug APK
        run: gradle assembleDebug --no-daemon
      - name: Upload APK Artifact
        uses: actions/upload-artifact@v4
        with:
          name: DualCam-debug-apk
          path: app/build/outputs/apk/debug/app-debug.apk
`,
  },
  {
    path: 'DualCam-Android/README.md',
    content: `# DualCam Native Android (True Simultaneous Front + Back Cameras)

This native Kotlin project uses Android 11+ **Camera2 \`getConcurrentCameraIds()\`** so **both rear and front cameras stream and record simultaneously**—bypassing the single-camera limit enforced by mobile web browsers and WebViews.

## Option A: Build the APK automatically on GitHub (No PC Setup)
1. Unzip this folder and upload its contents to a new GitHub repository.
2. Open the **Actions** tab on GitHub — the included workflow (\`.github/workflows/build-apk.yml\`) compiles \`app-debug.apk\` automatically in the cloud.
3. Download **DualCam-debug-apk** from the finished workflow run and install the \`.apk\` on your Android 11+ phone.

## Option B: Build in Android Studio
1. Open the \`DualCam-Android\` folder in **Android Studio**.
2. Wait for Gradle Sync, then click **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
3. Install \`app/build/outputs/apk/debug/app-debug.apk\` on your phone.
`,
  },
];

export function downloadNativeAndroidProjectZip(): void {
  const blob = createZipBlob(ANDROID_FILES);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'DualCam-Android-APK-Project.zip';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}
