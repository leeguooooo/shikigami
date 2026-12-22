// Offline executable double for Windows release tests.
const args = process.argv.slice(2);
if (args[0] === "auth" && args[1] === "status") {
  console.log(JSON.stringify({ identities: { user: { openId: "ou_owner0001", status: "ready" } } }));
} else if (args[0] === "im" && args[1] === "+chat-messages-list" && args.includes("oc_chat0001")) {
  console.log(JSON.stringify({ok:true,identity:"user",data:{messages:[{
    chat_id:"oc_chat0001",message_id:"om_answer01",content:"native-read-ok",sender:{id:"ou_peer00001",name:"Fixture"}
  }]}}));
} else {
  process.exitCode = 1;
}
export {};
