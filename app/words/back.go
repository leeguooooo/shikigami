package words

// Back is for signing in to a chat app again from a phone, once its sign-in ran
// out. What each app asks for on the way comes from the service.
type Back struct {
	Title, Button func(app string) string
	Sub, Yes      string
	Copy          string
	Done, OnMac   func(app string) string
	Gone          string
	// Prove stands under the prompt for a face or finger.
	Prove func(app string) string
}

var backZh = Back{
	Title: named("重新登录%s？"), Button: named("重新登录%s"),
	Sub: "登录过期了，这段时间没有人回。只能登回原来那个账号，接管的对话和设置都不变。要换账号或者断开，请回到 Mac 上操作。",
	Yes: "重新登录", Copy: "复制", Done: named("%s重新登录好了"), OnMac: named("%s要回到 Mac 上登录"),
	Gone:  "这次登录已经结束。如果还没有登录好，请再点一次「重新登录」。",
	Prove: named("在 Mac 上重新登录%s"),
}

var backEn = Back{
	Title: named("Sign in to %s again?"), Button: named("Sign in to %s again"),
	Sub: "The sign-in has expired, and nobody gets a reply there for now. Only the account from before can be signed in to. Covered chats and your settings stay as they are. To change accounts or disconnect, go to the Mac.",
	Yes: "Sign in again", Copy: "Copy", Done: named("Signed in to %s again"), OnMac: named("%s: sign in on the Mac"),
	Gone:  "This sign-in is over. If it did not go through, choose Sign in again once more.",
	Prove: named("Sign in to %s again on your Mac"),
}

var backJa = Back{
	Title: named("%s に再ログインしますか？"), Button: named("%s に再ログイン"),
	Sub: "ログインの期限が切れていて、今は返信できません。ログインできるのは、これまでと同じアカウントだけです。任せているチャットと設定はそのままです。アカウントの変更や切断は Mac で行ってください。",
	Yes: "再ログイン", Copy: "コピー", Done: named("%s に再ログインしました"), OnMac: named("%s は Mac でログインしてください"),
	Gone:  "このログインは終了しました。まだ完了していない場合は、もう一度「再ログイン」を押してください。",
	Prove: named("Mac で %s に再ログイン"),
}

var backEs = Back{
	Title: named("¿Volver a entrar en %s?"), Button: named("Volver a entrar en %s"),
	Sub: "La sesión ha caducado y por ahora nadie recibe respuesta ahí. Solo se puede entrar en la cuenta de antes. Los chats cubiertos y tus ajustes no cambian. Para cambiar de cuenta o desconectar, ve al Mac.",
	Yes: "Volver a entrar", Copy: "Copiar", Done: named("Has vuelto a entrar en %s"), OnMac: named("%s: entra en el Mac"),
	Gone:  "Este inicio de sesión ha terminado. Si no se completó, vuelve a pulsar Volver a entrar.",
	Prove: named("Volver a entrar en %s en tu Mac"),
}
