"""シードSQLを生成するスクリプト。

実開催セミナー「美尻・美姿勢 いきいき体操」の参加者・評価結果と
マスタデータ（セラピスト・リスクタグ定義・エクササイズ）を生成する。
実行: python3 seed/generate.py > seed/seed.sql
"""
import json
import sys

REPLACE_MODE = "--replace" in sys.argv
INS = "INSERT OR IGNORE" if REPLACE_MODE else "INSERT"

PW = "pbkdf2$100000$E+GCd3XQKXGthczoei3n4Q==$2s0mBB4XSVn2ATrNQEFL0GpJEPgX9HQlSyhoeIBDT60="
PW_YUKO = "pbkdf2$100000$KOTzuWg+xVkGrQCC0XMztg==$Y7s8Adgp4uSFDPTSz0kGZkuZ2xaFOVTGe4mL6cFoBT8="
NOW = "strftime('%Y-%m-%dT%H:%M:%fZ','now')"


def q(v):
    if v is None:
        return "NULL"
    if isinstance(v, (int, float)):
        return str(v)
    if isinstance(v, (list, dict)):
        v = json.dumps(v, ensure_ascii=False)
    return "'" + str(v).replace("'", "''") + "'"


out = ["-- 自動生成: python3 seed/generate.py > seed/seed.sql", "PRAGMA foreign_keys = ON;"]
if REPLACE_MODE:
    out.extend([
        "-- 既存のダミーイベント・顧客関連データを削除（セラピスト・マスタは保持）",
        "DELETE FROM event_chat_messages;",
        "DELETE FROM cheers;",
        "DELETE FROM feed_posts;",
        "DELETE FROM exercise_logs;",
        "DELETE FROM periodic_evaluations;",
        "DELETE FROM daily_condition_logs;",
        "DELETE FROM karte_records;",
        "DELETE FROM posture_reports;",
        "DELETE FROM posture_assessments;",
        "DELETE FROM event_participants;",
        "DELETE FROM events;",
        "DELETE FROM prescription_items;",
        "DELETE FROM prescriptions;",
        "DELETE FROM member_risk_tags;",
        "DELETE FROM intake_forms;",
        "DELETE FROM member_devices;",
        "DELETE FROM member_profiles;",
        "DELETE FROM users WHERE role = 'member';",
        "DELETE FROM exercises;",
    ])

# ---------- リスクタグ定義 ----------
tags = [
    ("knee", "膝痛注意", "🦵", "amber", ["深いスクワット", "正座・しゃがみ込み", "ジャンプ・踏み込み動作"], ["椅子に座っての膝伸ばし", "浅いスクワット（膝はつま先より前に出さない）", "タオルつぶし"]),
    ("lumbar_kyphosis", "腰痛・円背傾向", "🧍", "orange", ["体幹の強い前屈", "勢いをつけた体のひねり", "うつ伏せでの反らし運動"], ["座って骨盤の前後傾", "胸を開くストレッチ（壁を使う）", "あご引き運動"]),
    ("bp_dizziness", "高血圧・めまい注意", "❤️", "rose", ["息を止めて力む動作", "頭を心臓より下げる姿勢", "急な立ち上がり・方向転換"], ["声を出して数えながら呼吸を続ける", "座位中心のメニュー", "立ち上がりは3秒かけてゆっくり"]),
    ("balance", "バランス低下", "⚖️", "violet", ["支えなしの片脚立ち", "目を閉じての立位動作", "素早いステップ"], ["椅子の背や壁に手を添える", "座位でのバリエーション", "足幅を広げて行う"]),
    ("shoulder", "肩痛注意", "💪", "sky", ["痛みの出る高さまでの腕上げ", "反動をつけた腕回し"], ["痛みのない範囲での腕上げ", "テーブル上で腕を滑らせる運動"]),
    ("osteoporosis", "骨粗鬆症注意", "🦴", "teal", ["強い前屈・ひねり", "衝撃の加わる動き（ジャンプ）"], ["背筋を伸ばす運動", "支えありのかかと上げ"]),
]
for i, (code, label, icon, color, avoid, alt) in enumerate(tags):
    out.append(f"{INS} INTO risk_tag_definitions VALUES ({q(code)},{q(label)},{q(icon)},{q(color)},{q(avoid)},{q(alt)},{i});")

# ---------- セラピスト（大塚 和宏・内藤 裕子） ----------
out.append(
    f"{INS} INTO users (id,role,login_id,password_hash,name,name_kana,nickname,font_scale,created_at,updated_at) VALUES "
    f"('t1','therapist','kotsuka@creativesd.net',{q(PW)},'大塚 和宏','おおつか かずひろ','かずひろ','normal',{NOW},{NOW});"
)
out.append(
    f"{INS} INTO users (id,role,login_id,password_hash,name,name_kana,nickname,font_scale,created_at,updated_at) VALUES "
    f"('t2','therapist','masao0822yuko0616@gmail.com',{q(PW_YUKO)},'内藤 裕子','ないとう ゆうこ','ゆうこ','normal',{NOW},{NOW});"
)

# ---------- 実参加者（「美尻・美姿勢 いきいき体操」24名） ----------
members = [
    ("m1", "WL-0001", "西山", "にしやま", "inv-wl-0001"),
    ("m2", "WL-0002", "ますみ", "ますみ", "inv-wl-0002"),
    ("m3", "WL-0003", "米田", "よねだ", "inv-wl-0003"),
    ("m4", "WL-0004", "たねこ", "たねこ", "inv-wl-0004"),
    ("m5", "WL-0005", "升田", "ますだ", "inv-wl-0005"),
    ("m6", "WL-0006", "藤本", "ふじもと", "inv-wl-0006"),
    ("m7", "WL-0007", "あまら", "あまら", "inv-wl-0007"),
    ("m8", "WL-0008", "好美", "よしみ", "inv-wl-0008"),
    ("m9", "WL-0009", "東 和子", "ひがし かずこ", "inv-wl-0009"),
    ("m10", "WL-0010", "大塚 枡子", "おおつか ますこ", "inv-wl-0010"),
    ("m11", "WL-0011", "宏男", "ひろお", "inv-wl-0011"),
    ("m12", "WL-0012", "東原", "ひがしはら", "inv-wl-0012"),
    ("m13", "WL-0013", "上田", "うえだ", "inv-wl-0013"),
    ("m14", "WL-0014", "朱美", "あけみ", "inv-wl-0014"),
    ("m15", "WL-0015", "伊都子", "いつこ", "inv-wl-0015"),
    ("m16", "WL-0016", "山口", "やまぐち", "inv-wl-0016"),
    ("m17", "WL-0017", "渡部", "わたなべ", "inv-wl-0017"),
    ("m18", "WL-0018", "増永", "ますなが", "inv-wl-0018"),
    ("m19", "WL-0019", "恵", None, "inv-wl-0019"),
    ("m20", "WL-0020", "黒田 辻子", "くろだ つじこ", "inv-wl-0020"),
    ("m21", "WL-0021", "城戸 千登勢", "きど ちとせ", "inv-wl-0021"),
    ("m22", "WL-0022", "客井 恒子", None, "inv-wl-0022"),
    ("m23", "WL-0023", "久重 房子", "ひさしげ ふさこ", "inv-wl-0023"),
    ("m24", "WL-0024", "二宮 洋子", "にのみや ようこ", "inv-wl-0024"),
]
for mid, code, name, kana, inv in members:
    out.append(
        f"INSERT INTO users (id,role,member_code,invite_code,invite_expires_at,name,name_kana,nickname,birth_date,font_scale,created_at,updated_at) VALUES "
        f"({q(mid)},'member',{q(code)},{q(inv)},'2099-12-31T00:00:00.000Z',{q(name)},{q(kana)},{q(name)},NULL,'normal',{NOW},{NOW});")
    out.append(f"INSERT INTO member_profiles (user_id,therapist_id,gender,phone,notes) VALUES ({q(mid)},'t1',NULL,NULL,NULL);")

# ---------- エクササイズ ----------
def yt(name):
    from urllib.parse import quote
    return "https://www.youtube.com/results?search_query=" + quote(name + " 高齢者 体操")

exercises = [
    (
        "ex1",
        "マーメイド伸び",
        "使う筋肉：お腹・腰まわり（反り腰・猫背リセット）",
        ["椅子に深く座り、背すじを伸ばす", "片手を頭の上に上げ、体を横に気持ちよく伸ばす", "左右5回ずつ行う"],
        "痛みの出ない範囲で、呼吸を止めずに行いましょう。",
        "sitting",
        [],
        None,
        5,
        1,
        None,
    ),
    (
        "ex2",
        "骨盤ゆらゆら",
        "使う筋肉：骨盤底筋・脚の付け根（腰椎・骨盤の連動）",
        ["椅子に浅めに座る", "おへそを前に出すように骨盤を起こし、次に背中を丸めるように倒す", "往復5〜10回ゆっくり行う"],
        "腰に痛みが出る場合は動きを小さくしましょう。",
        "sitting",
        [],
        None,
        10,
        1,
        None,
    ),
    (
        "ex3",
        "座って足踏み・股上げ",
        "使う筋肉：脚の付け根・太もも（つまずき予防・歩行力）",
        ["椅子に座り、背すじを伸ばす", "太ももを交互にしっかり持ち上げて足踏みする", "左右10回ずつ行う"],
        "体が後ろに倒れないように意識しましょう。",
        "sitting",
        [],
        None,
        10,
        1,
        None,
    ),
    (
        "ex4",
        "つま先3秒キープ",
        "使う筋肉：骨盤底筋・脚の付け根（腰椎・骨盤の連動）",
        ["椅子の背に軽く手を添えて立つ", "かかとを上げてつま先立ちになり、3秒キープする", "10回×1〜2セット行う"],
        "ふらつく場合は必ず椅子や壁につかまって行いましょう。",
        "standing",
        [],
        None,
        10,
        2,
        3,
    ),
    (
        "ex5",
        "飛行機ポーズ",
        "使う筋肉：お尻・背中・バランス",
        ["椅子の背につかまって立つ", "片脚を後ろへゆっくり引き、上体を少し前に傾ける", "左右5回ずつ行う"],
        "バランスを崩さないよう、しっかり支えを持って行いましょう。",
        "standing",
        ["balance"],
        "ex2",
        5,
        1,
        None,
    ),
    (
        "ex6",
        "踏み込みツイスト",
        "使う筋肉：太もも・お尻・お腹まわり",
        ["胸の前で手を合わせ、片脚を斜め前に踏み込む", "踏み込んだ脚の方向へ上体をひねる", "左右5回ずつ行う"],
        "膝が内側に入らないように注意して行いましょう。",
        "standing",
        ["knee"],
        "ex3",
        5,
        1,
        None,
    ),
]
for e in sorted(exercises, key=lambda x: 0 if x[7] is None else 1):
    eid, name, desc, steps, caut, posture, contra, alt, reps, sets, hold = e
    out.append(f"{INS} INTO exercises VALUES ({q(eid)},{q(name)},{q(desc)},{q(steps)},{q(caut)},NULL,{q(yt(name))},{q(posture)},{q(contra)},{q(alt)},{q(reps)},{q(sets)},{q(hold)});")

# ---------- イベント（美尻・美姿勢 いきいき体操 4回分） ----------
events = [
    ("e_20261119", "美尻・美姿勢 いきいき体操（11/19）", "運動機能チェック（開眼片足立ち・椅子立ち上がり）", "2026-11-19T01:00:00.000Z", "2026-11-19T02:30:00.000Z", "ikiiki-token-20261119"),
    ("e_20261127", "美尻・美姿勢 いきいき体操（11/27）", "運動機能チェック（75〜79歳枠：開眼片足立ち・椅子立ち上がり・指輪っかテスト）", "2026-11-27T01:00:00.000Z", "2026-11-27T02:30:00.000Z", "ikiiki-token-20261127"),
    ("e_20261128", "美尻・美姿勢 いきいき体操（11/28）", "運動機能チェック（開眼片足立ち・椅子立ち上がり・指輪っかテスト）", "2026-11-28T01:00:00.000Z", "2026-11-28T02:30:00.000Z", "ikiiki-token-20261128"),
    ("e_20261216", "美尻・美姿勢 いきいき体操（12/16）", "運動機能チェック（開眼片足立ち・椅子立ち上がり・指輪っかテスト）", "2026-12-16T01:00:00.000Z", "2026-12-16T02:30:00.000Z", "ikiiki-token-20261216"),
]
for eid, title, desc, start_at, end_at, token in events:
    out.append(
        f"INSERT INTO events (id,therapist_id,type,title,description,venue,start_at,end_at,capacity,status,checkin_token,review_prescription_id,created_at,updated_at) VALUES "
        f"({q(eid)},'t1','group',{q(title)},{q(desc)},NULL,{q(start_at)},{q(end_at)},20,'completed',{q(token)},NULL,{q(start_at)},{q(end_at)});"
    )

# ---------- 参加記録 & 定期評価（体力測定） ----------
evaluations = [
    # 11/19 (木)
    ("e_20261119", "2026-11-19", "m1", 4, 30, None),
    ("e_20261119", "2026-11-19", "m2", 60, 18, None),
    ("e_20261119", "2026-11-19", "m3", 2, 19, None),
    ("e_20261119", "2026-11-19", "m4", None, 19, None),
    ("e_20261119", "2026-11-19", "m5", 25, 20, None),
    ("e_20261119", "2026-11-19", "m6", 40, 22, None),
    # 11/27 (金)
    ("e_20261127", "2026-11-27", "m7", 5, 18, "Y"),
    ("e_20261127", "2026-11-27", "m8", 5, 17, "Y"),
    ("e_20261127", "2026-11-27", "m9", 5, 20, "Y"),
    ("e_20261127", "2026-11-27", "m10", 8, 15, "Y"),
    ("e_20261127", "2026-11-27", "m11", 9, 18, "N"),
    ("e_20261127", "2026-11-27", "m12", 15, 13, "Y"),
    ("e_20261127", "2026-11-27", "m13", 60, 13, "N"),
    # 11/28 (土)
    ("e_20261128", "2026-11-28", "m14", 120, 29, "N"),
    ("e_20261128", "2026-11-28", "m15", 40, 20, "Y"),
    ("e_20261128", "2026-11-28", "m16", 120, 28, "Y"),
    ("e_20261128", "2026-11-28", "m17", 6, 16, "N"),
    ("e_20261128", "2026-11-28", "m18", 110, 25, "N"),
    ("e_20261128", "2026-11-28", "m19", 118, 26, "N"),
    # 12/16 (水)
    ("e_20261216", "2026-12-16", "m20", 20, 20, "N"),
    ("e_20261216", "2026-12-16", "m21", 4, 18, "Y"),
    ("e_20261216", "2026-12-16", "m22", 1, 20, "N"),
    ("e_20261216", "2026-12-16", "m23", 2, 0, "Y"),
    ("e_20261216", "2026-12-16", "m9", 10, 30, "Y"),
    ("e_20261216", "2026-12-16", "m24", 1.12, 32, "Y"),
    ("e_20261216", "2026-12-16", "m10", 10, 14, "Y"),
]

for idx, (eid, eval_date, mid, one_leg, cs30, ring) in enumerate(evaluations, start=1):
    ts = f"{eval_date}T01:00:00.000Z"
    out.append(
        f"INSERT INTO event_participants VALUES ({q(eid)},{q(mid)},'attended',{q(ts)},{q(ts)},'manual');"
    )
    out.append(
        f"INSERT INTO periodic_evaluations (id,member_id,therapist_id,eval_date,cs30,grip_r,grip_l,one_leg_r,one_leg_l,tug,ring_test,advice,next_goal,created_at) VALUES "
        f"({q('pe_' + str(idx))},{q(mid)},'t1',{q(eval_date)},{q(cs30)},NULL,NULL,{q(one_leg)},NULL,NULL,{q(ring)},NULL,NULL,{q(ts)});"
    )

# ---------- 処方・実施記録・みんなのフィード・応援（ダミー） ----------
ex_by_id = {e[0]: e for e in exercises}
sample_rx = {
    "m1": ["ex1", "ex4", "ex5", "ex6"],
    "m2": ["ex1", "ex2", "ex3", "ex4"],
    "m9": ["ex1", "ex4", "ex5", "ex6"],
    "m10": ["ex1", "ex3", "ex4", "ex6"],
    "m14": ["ex1", "ex4", "ex5", "ex6"],
    "m20": ["ex1", "ex2", "ex4", "ex5"],
}
for mid, items in sample_rx.items():
    pid = f"p_{mid}"
    out.append(
        f"INSERT INTO prescriptions VALUES ({q(pid)},{q(mid)},'t1',NULL,'美尻・美姿勢 ホームエクササイズ',NULL,'event_broadcast','active','2026-12-16',NULL,'2026-12-16T03:00:00.000Z');"
    )
    for i, ex_id in enumerate(items):
        e = ex_by_id[ex_id]
        out.append(
            f"INSERT INTO prescription_items VALUES ({q(pid + '_' + str(i))},{q(pid)},{q(ex_id)},{q(e[8])},{q(e[9])},{q(e[10])},'毎日',NULL,{i});"
        )

feed_samples = [
    ("lg_d1", "fp_d1", "m9", "2026-12-17", 2, 1, "「マーメイド伸び」ほか4種目の自主トレを完了しました", "2026-12-17T09:30:00.000Z"),
    ("lg_d2", "fp_d2", "m9", "2026-12-18", 3, 1, "「マーメイド伸び」ほか4種目の自主トレを完了しました", "2026-12-18T10:15:00.000Z"),
    ("lg_d3", "fp_d3", "m10", "2026-12-18", 2, 2, "「つま先3秒キープ」までしっかりできました！", "2026-12-18T08:40:00.000Z"),
    ("lg_d4", "fp_d4", "m14", "2026-12-19", 4, 0, "「飛行機ポーズ」バランスを意識して頑張りました", "2026-12-19T01:20:00.000Z"),
    ("lg_d5", "fp_d5", "m20", "2026-12-19", 1, 2, "無理のない範囲で2種目クリアしました！", "2026-12-19T02:10:00.000Z"),
]
for lid, fpid, mid, dstr, streak, pain, msg, ts in feed_samples:
    item_ids = [f"p_{mid}_{i}" for i in range(len(sample_rx[mid]))]
    out.append(
        f"INSERT INTO exercise_logs VALUES ({q(lid)},{q(mid)},{q('p_' + mid)},{q(dstr)},{q(item_ids)},1,{pain},NULL,{q(ts)});"
    )
    out.append(
        f"INSERT INTO feed_posts VALUES ({q(fpid)},{q(mid)},{q(lid)},{q(msg)},{streak},{q(ts)});"
    )

cheer_samples = [
    ("ch_d1", "fp_d1", "m10", "clap"),
    ("ch_d2", "fp_d1", "m20", "flower"),
    ("ch_d3", "fp_d2", "m14", "fire"),
    ("ch_d4", "fp_d3", "m9", "muscle"),
    ("ch_d5", "fp_d4", "m9", "clap"),
    ("ch_d6", "fp_d4", "m10", "fire"),
    ("ch_d7", "fp_d5", "m9", "flower"),
]
for cid, fpid, frm, stamp in cheer_samples:
    out.append(f"INSERT INTO cheers VALUES ({q(cid)},{q(fpid)},{q(frm)},{q(stamp)},NULL,'2026-12-19T03:00:00.000Z');")

# ---------- 体操グループチャット（ダミー） ----------
chat_samples = [
    ("cm_d1", "e_20261216", "t1", "先日の体操お疲れさまでした！まずは1日2種目から、無理のない範囲で続けてみましょう😊", "2026-12-16T05:00:00.000Z"),
    ("cm_d2", "e_20261216", "m9", "ありがとうございました！マーメイド伸びが気持ちよくて毎朝やっています。", "2026-12-17T01:00:00.000Z"),
    ("cm_d3", "e_20261216", "m10", "つま先3秒キープ、最初はふらつきましたが椅子につかまると安定しますね！", "2026-12-18T02:30:00.000Z"),
    ("cm_d4", "e_20261216", "m20", "みなさんの頑張りを見て私も今日チェックつけました！よろしくお願いします。", "2026-12-19T01:10:00.000Z"),
    ("cm_d5", "e_20261128", "t1", "11/28参加のみなさん、調子はいかがですか？飛行機ポーズは椅子につかまって安全にどうぞ！", "2026-12-17T04:00:00.000Z"),
    ("cm_d6", "e_20261128", "m14", "毎日続けています！背筋が伸びてきた気がします。", "2026-12-18T06:00:00.000Z"),
]
for cmid, eid, sid, msg, ts in chat_samples:
    out.append(
        f"INSERT INTO event_chat_messages VALUES ({q(cmid)},{q(eid)},{q(sid)},{q(msg)},{q(ts)});"
    )

# ---------- 美尻体操 30日チェック票（ダミー） ----------
goal_samples = [
    ("m9", "階段を息切れせずにすいすい上れるようになる！"),
    ("m10", "毎日2種目以上続けて15分パーソナルを目指す"),
    ("m14", "姿勢をまっすぐ保ってウォーキングを楽しむ"),
    ("m20", "転ばない体づくりと腰痛予防"),
]
for mid, gtxt in goal_samples:
    out.append(
        f"INSERT INTO check_sheet_goals VALUES ({q(mid)},{q(gtxt)},'2026-12-16','2026-12-19T02:00:00.000Z');"
    )

sheet_samples = [
    ("m9", 1, "2026-12-16", ["mermaid", "tiptoe"]),
    ("m9", 2, "2026-12-17", ["mermaid", "tiptoe", "airplane"]),
    ("m9", 3, "2026-12-18", ["mermaid", "twist"]),
    ("m9", 4, "2026-12-19", ["mermaid", "tiptoe", "airplane", "twist"]),
    ("m10", 1, "2026-12-16", ["mermaid", "tiptoe"]),
    ("m10", 2, "2026-12-17", ["tiptoe"]),
    ("m10", 3, "2026-12-18", ["mermaid", "tiptoe", "twist"]),
    ("m14", 1, "2026-12-15", ["mermaid", "airplane"]),
    ("m14", 2, "2026-12-16", ["mermaid", "tiptoe", "airplane"]),
    ("m14", 3, "2026-12-17", ["tiptoe", "twist"]),
    ("m14", 4, "2026-12-18", ["mermaid", "tiptoe", "airplane"]),
    ("m14", 5, "2026-12-19", ["mermaid", "tiptoe", "airplane", "twist"]),
    ("m20", 1, "2026-12-18", ["mermaid", "tiptoe"]),
    ("m20", 2, "2026-12-19", ["mermaid", "airplane"]),
]
for idx, (mid, day_num, cdate, items) in enumerate(sheet_samples, start=1):
    out.append(
        f"INSERT INTO check_sheet_entries VALUES ({q('cse_' + str(idx))},{q(mid)},{day_num},{q(cdate)},{q(items)},{q(cdate + 'T10:00:00.000Z')});"
    )

print("\n".join(out))
