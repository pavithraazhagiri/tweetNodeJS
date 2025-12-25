/* const query = `SELECT username,tweet,date_time FROM user INNER JOIN tweet 
  ON user.user_id=tweet.user_id WHERE tweet.user_id
  IN (SELECT following_user_id FROM follower WHERE follower_user_id=${user_id}) 
  ORDER BY date_time DESC
  LIMIT 4` */

const express = require('express')
const app = express()
const {open} = require('sqlite')
const sqlite3 = require('sqlite3')
const bcrypt = require('bcrypt')
const jwt = require('jsonwebtoken')
const path = require('path')
const dbPath = path.join(__dirname, 'twitterClone.db')

app.use(express.json())

let db = null
const initializeDbAndServer = async () => {
  try {
    db = await open({
      filename: dbPath,
      driver: sqlite3.Database,
    })
    app.listen(3000, () => {
      console.log('Server running on http://localhost/3000')
    })
  } catch (e) {
    console.log(`Error: ${e}`)
    process.exit(1)
  }
}
initializeDbAndServer()

app.post('/register/', async (request, response) => {
  console.log('register')
  const {username, password, name, gender} = request.body
  const query = `SELECT * FROM user WHERE username='${username}'`
  const userDetails = await db.get(query)
  console.log(userDetails)
  if (userDetails === undefined) {
    if (password.length < 6) {
      response.status(400)
      response.send('Password is too short')
    } else {
      const hashedPassword = await bcrypt.hash(password, 10)
      console.log(hashedPassword)
      const registerQuery = `INSERT INTO user (username, password, name, gender) 
    VALUES('${username}','${hashedPassword}','${name}','${gender}')`
      await db.run(registerQuery)
      response.send('User created successfully')
    }
  } else {
    response.status(400)
    response.send('User already exists')
  }
})

app.post('/login/', async (request, response) => {
  console.log('login')
  const {username, password} = request.body
  const query = `SELECT * FROM user WHERE username='${username}'`
  const userDetails = await db.get(query)
  if (userDetails !== undefined) {
    const passwordMatched = await bcrypt.compare(password, userDetails.password)
    if (passwordMatched) {
      const payload = {username: username}
      const jwtToken = jwt.sign(payload, 'SECRET_TOKEN')
      response.send({jwtToken})
    } else {
      response.status(400)
      response.send('Invalid password')
    }
  } else {
    response.status(400)
    response.send('Invalid user')
  }
})

const authenticateToken = (request, response, next) => {
  const authHeader = request.headers['authorization']
  if (authHeader !== undefined) {
    const jwtToken = authHeader.split(' ')[1]
    jwt.verify(jwtToken, 'SECRET_TOKEN', (error, payload) => {
      if (error) {
        response.status(401)
        response.send('Invalid JWT Token')
      } else {
        const {username} = payload
        request.username = username
        next()
      }
    })
  } else {
    response.status(401)
    response.send('Invalid JWT Token')
  }
}

app.get('/user/tweets/feed/', authenticateToken, async (request, response) => {
  const {username} = request
  const getUserIdquery = `SELECT user_id FROM user WHERE username='${username}'`
  const userIdDetails = await db.get(getUserIdquery)
  const userId = userIdDetails.user_id
  const tweetQuery = `SELECT username,tweet,date_time FROM user INNER JOIN tweet ON user.user_id=tweet.user_id 
  WHERE user.user_id IN (SELECT following_user_id FROM follower WHERE follower_user_id=${userId})
  ORDER BY tweet.date_time DESC
  LIMIT 4`
  const tweetsDetails = await db.all(tweetQuery)
  response.send(
    tweetsDetails.map(eachTweet => ({
      username: eachTweet.username,
      tweet: eachTweet.tweet,
      dateTime: eachTweet.date_time,
    })),
  )
})

app.get('/user/following/', authenticateToken, async (request, response) => {
  const {username} = request
  const getUserIdquery = `SELECT user_id FROM user WHERE username='${username}'`
  const userIdDetails = await db.get(getUserIdquery)
  const userId = userIdDetails.user_id
  console.log(userId)
  const tweetQuery = `SELECT name FROM user
  WHERE user.user_id IN (SELECT following_user_id FROM follower WHERE follower_user_id=${userId})`
  const tweetsDetails = await db.all(tweetQuery)
  response.send(tweetsDetails)
})

app.get('/user/followers/', authenticateToken, async (request, response) => {
  const {username} = request
  const getUserIdquery = `SELECT user_id FROM user WHERE username='${username}'`
  const userIdDetails = await db.get(getUserIdquery)
  const userId = userIdDetails.user_id
  console.log(userId)
  const query = `SELECT name from user 
  WHERE user_id IN(SELECT follower_user_id FROM follower WHERE following_user_id=${userId})`
  const results = await db.all(query)
  response.send(results)
})

app.get('/tweets/:tweetId/', authenticateToken, async (request, response) => {
  const {username} = request
  const getUserIdquery = `SELECT user_id FROM user WHERE username='${username}'`
  const userIdDetails = await db.get(getUserIdquery)
  const userId = userIdDetails.user_id
  const {tweetId} = request.params
  const tweetQuery = `SELECT user_id FROM tweet WHERE tweet_id=${tweetId}`
  const userDetails = await db.get(tweetQuery)
  console.log(userDetails)
  const followerQuery = `SELECT * FROM follower 
  WHERE follower_user_id=${userId} AND following_user_id=${userDetails.user_id}`
  const followerDetails = await db.get(followerQuery)
  console.log(followerDetails)
  if (followerDetails === undefined) {
    response.status(401)
    response.send('Invalid Request')
  } else {
    const tweet = `SELECT tweet,date_time FROM tweet 
    WHERE tweet.tweet_id=${tweetId}`
    const tweetresult = await db.get(tweet)
    console.log(tweetresult)
    const replies = `SELECT COUNT(reply_id) as replies FROM reply
    WHERE tweet_id=${tweetId}`
    const repliesresult = await db.get(replies)
    console.log(repliesresult)
    const likes = `SELECT COUNT(like_id) as likes FROM like
     WHERE tweet_id=${tweetId}`
    const likesResult = await db.get(likes)
    console.log(likesResult)
    response.send({
      tweet: tweetresult.tweet,
      likes: likesResult.likes,
      replies: repliesresult.replies,
      dateTime: tweetresult.date_time,
    })
  }
})

app.get(
  '/tweets/:tweetId/likes/',
  authenticateToken,
  async (request, response) => {
    const {username} = request
    const getUserIdquery = `SELECT user_id FROM user WHERE username='${username}'`
    const userIdDetails = await db.get(getUserIdquery)
    const userId = userIdDetails.user_id
    console.log(userId)
    const {tweetId} = request.params
    const tweetQuery = `SELECT user_id FROM tweet WHERE tweet_id=${tweetId}`
    const userDetails = await db.get(tweetQuery)
    console.log(userDetails)
    const followerQuery = `SELECT * FROM follower 
  WHERE follower_user_id=${userId} AND following_user_id=${userDetails.user_id}`
    const followerDetails = await db.get(followerQuery)
    console.log(followerDetails)
    if (followerDetails === undefined) {
      response.status(401)
      response.send('Invalid Request')
    } else {
      const userQuery = `SELECT username from user 
      WHERE user_id IN (SELECT user_id FROM like WHERE tweet_id=${tweetId})`
      const results = await db.all(userQuery)
      console.log(results)
      console.log(results.map(eachResult => eachResult.username))
      response.send({
        likes: results.map(eachResult => eachResult.username),
      })
    }
  },
)

app.get(
  '/tweets/:tweetId/replies/',
  authenticateToken,
  async (request, response) => {
    const {username} = request
    const getUserIdquery = `SELECT user_id FROM user WHERE username='${username}'`
    const userIdDetails = await db.get(getUserIdquery)
    const userId = userIdDetails.user_id
    console.log(userId)
    const {tweetId} = request.params
    const tweetQuery = `SELECT user_id FROM tweet WHERE tweet_id=${tweetId}`
    const userDetails = await db.get(tweetQuery)
    console.log(userDetails)
    const followerQuery = `SELECT * FROM follower 
  WHERE follower_user_id=${userId} AND following_user_id=${userDetails.user_id}`
    const followerDetails = await db.get(followerQuery)
    console.log(followerDetails)
    if (followerDetails === undefined) {
      response.status(401)
      response.send('Invalid Request')
    } else {
      const query = `SELECT name,reply FROM user INNER JOIN reply ON user.user_id=reply.user_id 
      WHERE reply.tweet_id=${tweetId}`
      const results = await db.all(query)
      console.log(results)
      response.send({replies: results})
    }
  },
)

app.get('/user/tweets/', authenticateToken, async (request, response) => {
  const {username} = request
  const getUserIdquery = `SELECT user_id FROM user WHERE username='${username}'`
  const userIdDetails = await db.get(getUserIdquery)
  const userId = userIdDetails.user_id
  console.log(userId)
  const tweetsQuery = `SELECT tweet,COUNT(like_id) AS likes,COUNT(reply_id) AS replies,tweet.date_time as dateTime
  from 
  tweet LEFT JOIN reply 
  ON tweet.tweet_id=reply.tweet_id 
  LEFT JOIN like ON tweet.tweet_id=like.tweet_id
  WHERE tweet.tweet_id IN (SELECT tweet_id from tweet WHERE user_id=${userId})
  GROUP BY tweet.tweet_id
  ORDER BY tweet.date_time DESC
  `
  console.log(tweetsQuery)
  //const tweetsQuery = `SELECT tweet_id from tweet WHERE user_id=${userId}`
  const tweetIds = await db.all(tweetsQuery)
  console.log(tweetIds)
  response.send(tweetIds)
})

app.post('/user/tweets/', authenticateToken, async (request, response) => {
  const {username} = request
  const getUserIdquery = `SELECT user_id FROM user WHERE username='${username}'`
  const userIdDetails = await db.get(getUserIdquery)
  const userId = userIdDetails.user_id
  console.log(userId)
  const {tweet} = request.body
  const tweetQuery = `INSERT INTO tweet (tweet,user_id) VALUES ('${tweet}',${userId})`
  await db.run(tweetQuery)
  response.send('Created a Tweet')
})

app.delete(
  '/tweets/:tweetId/',
  authenticateToken,
  async (request, response) => {
    const {username} = request
    const getUserIdquery = `SELECT user_id FROM user WHERE username='${username}'`
    const userIdDetails = await db.get(getUserIdquery)
    const userId = userIdDetails.user_id
    console.log(userId)
    const {tweetId} = request.params
    const tweetQuery = `SELECT user_id FROM tweet WHERE tweet_id=${tweetId}`
    const userDetails = await db.get(tweetQuery)
    console.log(userDetails)
    if (userId !== userDetails.user_id) {
      response.status(401)
      response.send('Invalid Request')
    } else {
      const deleteQuery = `DELETE FROM tweet WHERE tweet_id=${tweetId}`
      await db.run(deleteQuery)
      response.send('Tweet Removed')
    }
  },
)

module.exports = app
