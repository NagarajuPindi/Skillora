const mysql = require('mysql2/promise');

async function fixSessionsTable() {
  try {
    const connection = await mysql.createConnection({
      host: 'localhost',
      user: 'root',
      password: 'root',
      database: 'skillswap'
    });

    console.log('Connected to MySQL');
    
    // Drop the incorrect sessions table
    await connection.execute('DROP TABLE IF EXISTS sessions');
    console.log('✅ Sessions table dropped (if existed)');
    
    connection.end();
    console.log('✅ Fix complete! The sessions table will be auto-created with correct schema when you start the server.');
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

fixSessionsTable();
