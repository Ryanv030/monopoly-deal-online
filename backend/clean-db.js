const { PrismaClient } = require('./src/generated/prisma');

const prisma = new PrismaClient();

async function cleanDatabase() {
  try {
    await prisma.$connect();
    
    // Delete all game actions first (due to foreign keys)
    await prisma.gameAction.deleteMany({});
    console.log('✅ Deleted all game actions');
    
    // Delete all player-related data
    await prisma.playerHand.deleteMany({});
    await prisma.playerBank.deleteMany({});
    await prisma.playerProperties.deleteMany({});
    console.log('✅ Deleted all player data');
    
    // Delete game states
    await prisma.gameState.deleteMany({});
    console.log('✅ Deleted all game states');
    
    // Delete players
    await prisma.player.deleteMany({});
    console.log('✅ Deleted all players');
    
    // Delete games
    await prisma.game.deleteMany({});
    console.log('✅ Deleted all games');
    
    console.log('\n🧹 Database cleaned successfully!');
    
  } catch (error) {
    console.error('❌ Error cleaning database:', error);
  } finally {
    await prisma.$disconnect();
  }
}

cleanDatabase();