const { PrismaClient } = require('./src/generated/prisma');

const prisma = new PrismaClient();

async function testConnection() {
  try {
    await prisma.$connect();
    console.log('✅ Database connected successfully');
    
    // Try to count games
    const gameCount = await prisma.game.count();
    console.log(`📊 Current games in database: ${gameCount}`);
    
    // List all games
    const games = await prisma.game.findMany({
      include: {
        players: true
      }
    });
    
    console.log('\n📋 Games:');
    games.forEach(game => {
      console.log(`  - Room ${game.roomCode}: ${game.status}, ${game.players.length} players`);
      game.players.forEach(player => {
        console.log(`    - ${player.name} (Host: ${player.isHost})`);
      });
    });
    
  } catch (error) {
    console.error('❌ Database connection failed:', error);
  } finally {
    await prisma.$disconnect();
  }
}

testConnection();