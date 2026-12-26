const functions = require('firebase-functions');
const { GoogleSpreadsheet } = require('google-spreadsheet');
const { GoogleAuth } = require('google-auth-library');

const sheetId = process.env.SHEET_ID || '10_sAOW3muawnKSmJm751wWzeKYOAI4QmAnHpbIdzYRk';
const auth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/spreadsheets'] });

async function backup(snap) {
    const data = snap.data();
    const client = await auth.getClient();
    const sheet = new GoogleSpreadsheet(sheetId, client);
    await sheet.loadInfo();
    const time = data.createdAt || data.timestamp || snap.createTime;
    await sheet.sheetsByIndex[0].addRow(
        {
            Time: time.toDate().toLocaleString('en-SG', { timeZone: 'Asia/Singapore' }),
            Name: data.singerName || data.name || 'Unknown',
            Handle: data.igHandle || data.instagramHandle || '',
            Song: data.song || data.songTitle || '',
            Artist: data.artist || '',
        },
        { raw: true },
    );
}

exports.backupRequestToSheet = functions.firestore.document('requests/{requestId}').onCreate(backup);
exports.backupEventRequestToSheet = functions.firestore
    .document('events/{eventId}/requests/{requestId}')
    .onCreate(backup);
