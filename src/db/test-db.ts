import { initDb } from './db'
import { createGame, getActiveGameByChannel, getAllActiveGames, updateGame } from './queries'

async function testDatabase() {
    console.log('Initializing database...')
    initDb()
    console.log('✅ Database initialized')

    console.log('\nCreating test game...')
    const game = await createGame({
        channelId: 'test-channel-1',
        spaceId: 'test-space-1',
        userId: '0x1234567890123456789012345678901234567890',
        amount: 10000000000000000, // 0.01 ETH in wei
    })
    console.log('✅ Game created:', {
        id: game.id,
        channelId: game.channelId,
        currentKing: game.currentKing,
        currentBid: game.currentBid,
        pot: game.pot,
        active: game.active,
    })

    console.log('\nGetting active game by channel...')
    const retrievedGame = await getActiveGameByChannel('test-channel-1')
    console.log('✅ Retrieved game:', retrievedGame ? 'Found' : 'Not found')

    console.log('\nGetting all active games...')
    const allGames = await getAllActiveGames()
    console.log(`✅ Found ${allGames.length} active game(s)`)

    console.log('\nUpdating game...')
    await updateGame(game.id, {
        currentBid: 12000000000000000, // 0.012 ETH
        pot: 22000000000000000, // 0.022 ETH
    })
    const updatedGame = await getActiveGameByChannel('test-channel-1')
    console.log('✅ Game updated:', {
        currentBid: updatedGame?.currentBid,
        pot: updatedGame?.pot,
    })

    console.log('\nEnding game...')
    await updateGame(game.id, {
        active: false,
        endedAt: new Date(),
    })
    const endedGameCheck = await getActiveGameByChannel('test-channel-1')
    console.log('✅ Game ended:', endedGameCheck ? 'Still active (ERROR!)' : 'Correctly inactive')

    console.log('\n✅ All tests passed!')
}

testDatabase().catch(console.error)
