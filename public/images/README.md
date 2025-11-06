# Images for King of the Hill Bot

Place your medieval-themed images here. These will be served at:
- Local: `http://localhost:3000/images/[filename]`
- Production: `https://your-app.onrender.com/images/[filename]`

## Suggested Images

Add these images to enhance your bot messages:

- `knight.png` - Medieval knight for the /start message
- `crown.png` - Crown for status/winner messages
- `battle.png` - Battle scene for game started
- `castle.png` - Castle for help message background

## Usage in Code

```typescript
await handler.sendMessage(channelId, "Your message", {
  attachments: [{
    type: 'image',
    url: `${process.env.BASE_URL}/images/knight.png`,
    alt: 'Medieval knight'
  }]
})
```

## Finding Medieval Images

You can find free medieval-themed images at:
- Unsplash.com (search "medieval knight", "crown", "castle")
- Pexels.com
- Pixabay.com

Make sure to use images with proper licensing!
