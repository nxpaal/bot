const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const { Sticker, StickerTypes } = require('wa-sticker-formatter');
const express = require('express');

// ==========================================
//   Server Web (Untuk Render & UptimeRobot)
// ==========================================
const app = express();
const port = process.env.PORT || 3000;

let latestQR = '';

app.get('/', (req, res) => {
    if (latestQR) {
        res.send(`
            <div style="text-align: center; font-family: sans-serif; margin-top: 50px;">
                <h2>Scan QR Code ini dengan WhatsApp kamu:</h2>
                <img src="https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(latestQR)}">
                <p>Halaman ini akan refresh otomatis setiap 10 detik...</p>
                <script>setTimeout(() => location.reload(), 10000);</script>
            </div>
        `);
    } else {
        res.send('<h2 style="text-align: center; margin-top: 50px; font-family: sans-serif;">✅ Bot WhatsApp sedang berjalan 24 jam!</h2>');
    }
});

app.listen(port, () => {
    console.log(`🌍 Web server berjalan di port ${port}`);
});

// ==========================================
//   WhatsApp Sticker Bot
//   Perintah: .s (kirim/reply gambar)
// ==========================================

const client = new Client({
    authStrategy: new LocalAuth(),
    puppeteer: {
        handleSIGINT: false,
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-gpu',
        ],
    },
});

// Tampilkan QR Code di terminal dan simpan untuk web
client.on('qr', (qr) => {
    latestQR = qr; // Simpan untuk ditampilkan di web
    console.log('\n========================================');
    console.log('  QR Code baru dibuat! Buka tab "App" di atas');
    console.log('========================================\n');
    qrcode.generate(qr, { small: true });
});

// Bot berhasil terhubung
client.on('ready', () => {
    latestQR = ''; // Hapus QR code dari web
    console.log('\n========================================');
    console.log('  ✅ Bot WhatsApp sudah ONLINE!');
    console.log('  Perintah: .s (kirim/reply gambar)');
    console.log('========================================\n');
});

// Bot terputus
client.on('disconnected', (reason) => {
    console.log('❌ Bot terputus:', reason);
    console.log('Mencoba menghubungkan ulang...');
    client.initialize();
});

// Error handling
client.on('auth_failure', (msg) => {
    console.error('❌ Autentikasi gagal:', msg);
});

// Mendengarkan SEMUA pesan (termasuk pesan dari diri sendiri)
client.on('message_create', async (msg) => {
    try {
        const text = msg.body ? msg.body.trim().toLowerCase() : '';

        // Perintah .s untuk membuat stiker
        if (text === '.s') {
            await handleStickerCommand(msg);
        }
    } catch (err) {
        console.error('Error saat memproses pesan:', err);
    }
});

/**
 * Menghandle perintah .s untuk membuat stiker
 */
async function handleStickerCommand(msg) {
    let media = null;

    // Cek apakah pesan mengandung gambar (kirim gambar + caption .s)
    if (msg.hasMedia) {
        media = await msg.downloadMedia();
    }
    // Cek apakah pesan adalah reply ke gambar
    else if (msg.hasQuotedMsg) {
        const quotedMsg = await msg.getQuotedMessage();
        if (quotedMsg && quotedMsg.hasMedia) {
            media = await quotedMsg.downloadMedia();
        }
    }

    // Validasi: tidak ada media ditemukan
    if (!media) {
        await msg.reply('⚠️ Kirim gambar dengan caption *.s* atau reply gambar dengan *.s*');
        return;
    }

    // Validasi: harus berupa gambar
    if (!media.mimetype || !media.mimetype.startsWith('image')) {
        await msg.reply('⚠️ Hanya gambar yang bisa dijadikan stiker!');
        return;
    }

    // Tentukan tujuan chat yang benar
    // Jika pesan dari diri sendiri: kirim ke msg.to (grup/kontak tujuan)
    // Jika pesan dari orang lain: kirim ke msg.from (pengirim)
    const chatId = msg.fromMe ? msg.to : msg.from;

    // Proses pembuatan stiker
    try {
        console.log(`📦 Membuat stiker untuk ${chatId}...`);

        const stickerBuffer = await createSticker(media.data);

        const stickerMedia = new MessageMedia(
            'image/webp',
            stickerBuffer.toString('base64'),
            'sticker.webp'
        );

        await client.sendMessage(chatId, stickerMedia, {
            sendMediaAsSticker: true,
            stickerAuthor: 'NFA',
            stickerName: 'Bot',
        });

        console.log(`✅ Stiker berhasil dikirim ke ${chatId}`);
    } catch (err) {
        console.error('Error membuat stiker:', err);
        await msg.reply('❌ Gagal membuat stiker. Coba lagi nanti.');
    }
}

/**
 * Membuat stiker dari data base64 gambar
 */
async function createSticker(base64Data) {
    const buffer = Buffer.from(base64Data, 'base64');

    const sticker = new Sticker(buffer, {
        pack: 'NFA',
        author: 'bot',
        type: StickerTypes.FULL,
        categories: ['🤩'],
        quality: 70,
    });

    return await sticker.toBuffer();
}

// Mulai bot
console.log('\n🚀 Memulai WhatsApp Sticker Bot...\n');
client.initialize();
