// Comparing and marking words, for the finder and for the filters of the lists.

// Characters of this site in their traditional and their simplified form, by pairs: a visitor may type either.
// A character that is missing here is still found when it is typed as it is written.
const PAIRS = "並并亞亚來来係系個个們们偵侦偽伪備备傳传僅仅價价億亿儕侪優优儲储內内兩两冊册凱凯別别刪删則则剛刚創创劃划劉刘動动務务勢势勵励匯汇區区協协卻却參参吳吴呂吕員员問问啟启單单嘯啸嚴严國国圍围園园圓圆圖图團团執执堅坚報报場场塊块壓压夠够奮奋學学實实審审寬宽將将專专尋寻對对導导屆届層层屬属島岛嶸嵘嶺岭嶼屿師师帶带幀帧幫帮幾几庫库廈厦廟庙廠厂廣广廳厅張张強强徑径從从復复惡恶態态憶忆應应戰战戲戏戶户捨舍採采換换揮挥損损摯挚擁拥擇择擋挡擔担據据擬拟擴扩擷撷擺摆攜携攝摄攤摊敗败數数斷断時时暫暂書书會会東东條条棟栋楊杨業业極极榮荣構构樂乐樓楼標标樣样樹树機机檔档檢检檻槛權权歐欧歡欢歷历殘残氣气決决沒没況况淺浅減减測测準准溫温滿满漁渔潛潜濃浓濾滤灣湾災灾為为無无熱热營营爾尔牆墙狀状獎奖獲获獻献現现環环產产畢毕畫画異异當当疊叠療疗發发監监眾众碩硕確确碼码礎础禦御禮礼種种積积穩稳競竞筆笔節节範范築筑篩筛簡简簽签籌筹紀纪約约紅红紋纹納纳紐纽級级細细紹绍終终組组結结絡络給给統统經经綠绿維维網网緊紧線线緣缘編编練练緻致縣县縮缩總总績绩繞绕繫系繳缴繼继續续罷罢羅罗義义習习聖圣聞闻聯联聲声職职聽听脈脉腦脑腳脚臨临臺台與与興兴舉举艙舱艦舰莊庄華华萬万葉叶著着蒞莅蓋盖蕭萧薩萨藝艺蘇苏處处虛虚號号螢萤術术衛卫補补裝装裡里製制複复見见規规視视親亲覺觉覽览觀观觸触計计訊讯討讨訓训記记訪访設设許许診诊註注評评詞词詠咏詢询試试話话該该詳详誌志認认語语誠诚誤误說说誰谁課课誼谊調调談谈請请論论諮谘講讲謝谢證证識识譜谱議议護护譽誉讀读變变讓让讚赞豐丰負负貢贡責责貴贵買买費费貼贴貿贸賀贺資资賓宾賞赏賣卖賦赋質质賴赖賽赛贊赞趙赵跡迹踐践踴踊蹤踪躍跃車车軌轨軟软軸轴較较載载輔辅輕轻輛辆輪轮輯辑輸输輻辐轉转辦办農农迴回這这連连週周進进遊游運运過过達达遙遥遠远適适遲迟遷迁選选還还邊边邏逻郵邮鄉乡鄭郑鄰邻醫医釋释針针銘铭銳锐銷销錄录錢钱錯错鍵键鎮镇鏈链鏗铿鏡镜鐘钟鐵铁長长門门閉闭開开間间閘闸閱阅關关陣阵陰阴陳陈陽阳隊队階阶際际隨随險险隱隐雖虽雙双雜杂離离難难雲云電电韋韦韌韧韓韩響响頁页頂顶項项順顺須须預预頒颁頓顿領领頭头頸颈頻频顆颗題题額额願愿類类顧顾顯显風风颱台飛飞養养餘余館馆餾馏馬马駐驻駕驾駿骏騰腾驅驱驕骄驗验體体鬆松鬧闹魯鲁鳥鸟鳳凤麵面麼麽黃黄點点齊齐龍龙";
const SIMPLE = new Map();
for (let i = 0; i < PAIRS.length; i += 2) SIMPLE.set(PAIRS[i], PAIRS[i + 1]);

const known = new Map();
const plain = (c) => {
  const n = c.charCodeAt(0);
  if (n >= 0x3400 && n < 0xa000) return SIMPLE.get(c) ?? c;
  if (n > 0xff00 && n < 0xff5f) c = String.fromCharCode(n - 0xfee0);       // full-width letters and digits
  if (n === 0x3000 || n === 0xa0) return " ";
  if ((n >= 0x2010 && n <= 0x2015) || n === 0x2212) return "-";
  if (n === 0x2018 || n === 0x2019) return "'";
  if (n === 0x110 || n === 0x111) return "d";                              // Vietnamese
  return c.normalize("NFD")[0].toLowerCase()[0];
};

// The form in which texts are compared: small letters, no accents, simplified characters.
// It has the same length as the text, so a place in one is the same place in the other.
export const fold = (text) => {
  let out = "";
  for (const c of text.split("")) {
    let p = known.get(c);
    if (p === undefined) known.set(c, (p = plain(c)));
    out += p;
  }
  return out;
};

export const han = (text) => /\p{Script=Han}/u.test(text);

// Where a word stands in a text (both folded), or -1. A short Latin one counts only at the beginning of a word: "sar" is not in "adversarial"
export const place = (text, word, from = 0) => {
  let at = text.indexOf(word, from);
  if (/^[a-z]{1,3}$/.test(word)) while (at > 0 && /[a-z\d]/.test(text[at - 1])) at = text.indexOf(word, at + 1);
  return at;
};

// Marks the given words (already folded) inside elements, without touching their markup: ::highlight(search) in _type.scss, ::highlight(finder) in _finder.scss
export const mark = (elements, words, name = "search") => {
  if (!window.Highlight) return;
  const ranges = [];
  words = words.filter((word) => word.length > 1 || han(word));
  // a word may lie across several pieces of a line: <span class="nb"> keeps words of a title together
  const line = (node) => node.parentElement.closest(":not(.nb)");
  if (words.length) for (const element of elements) {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node && ranges.length < 600) {
      const nodes = [node], own = line(node);
      while ((node = walker.nextNode()) && line(node) === own) nodes.push(node);
      const text = fold(nodes.map((n) => n.data).join(""));
      const spot = (at) => { let i = 0; while (at > nodes[i].length) at -= nodes[i++].length; return [nodes[i], at]; };
      for (const word of words)
        for (let at = place(text, word); at >= 0; at = place(text, word, at + word.length)) {
          const range = new Range();
          range.setStart(...spot(at));
          range.setEnd(...spot(at + word.length));
          ranges.push(range);
        }
    }
  }
  ranges.length ? CSS.highlights.set(name, new Highlight(...ranges)) : CSS.highlights.delete(name);
};
