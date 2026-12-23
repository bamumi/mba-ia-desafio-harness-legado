import { app } from './http/app'
import { runtimeConfig } from './config/runtime'

const port = runtimeConfig().port

app.listen(port, () => {
  console.log(`API rodando em http://localhost:${port}`)
})
