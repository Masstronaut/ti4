export const appStateUrl = { current: new URL('http://localhost/') }

export const page = {
  get url() {
    return appStateUrl.current
  },
  get data() {
    return {}
  },
}
