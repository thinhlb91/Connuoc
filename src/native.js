// ================= APP DI ĐỘNG + QUYỀN RIÊNG TƯ (chạy sau mọi script) =================
// Thẻ "Quyền riêng tư & dữ liệu" ở cuối tab Cẩm nang: chính sách (privacy.html đóng gói trong app, mở ngay trong app).
// Chỉ trong app: thanh trạng thái tối, tắt màn hình chờ, nút Back Android, thông báo nhắc trước khung giờ cá ăn đẹp.
(function(){const f=renderGuide;renderGuide=function(){f();const el=$('guideBody');if(!el||$('privCard'))return;
  el.insertAdjacentHTML('beforeend',`<div class="card guide" id="privCard"><h4>Quyền riêng tư &amp; dữ liệu</h4>
    <p>Con Nước là công cụ dự báo: không có tài khoản, không lưu nhật ký hay ảnh của bạn. Vị trí chỉ dùng để tính dự báo và lưu tạm trên máy (cùng bản dự báo gần nhất để xem khi mất sóng).</p>
    <p><a href="#" id="privOpen">Chính sách quyền riêng tư</a></p></div>`)}})();
// mở chính sách ngay trong app (bảng chi tiết), không cần mạng
document.addEventListener('click',async e=>{if(!e.target.closest('#privOpen'))return;e.preventDefault();
  try{const t=await (await fetch('privacy.html')).text();const m=t.match(/<main[^>]*>([\s\S]*)<\/main>/i);
    $('detTitle').textContent='Chính sách quyền riêng tư';$('detBody').innerHTML=`<div class="privdoc">${m?m[1]:t}</div>`;$('detSheet').classList.remove('hidden');$('detSheet').querySelector('.in').scrollTop=0}
  catch(err){toast('Không mở được chính sách quyền riêng tư')}});

(function(){if(!window.CN_NATIVE)return;const P=window.Capacitor.Plugins||{};
  try{P.StatusBar&&P.StatusBar.setStyle({style:'DARK'});if(window.CN_NATIVE==='android'&&P.StatusBar)P.StatusBar.setBackgroundColor({color:'#0A1020'})}catch(e){}
  window.addEventListener('load',()=>{setTimeout(()=>{try{P.SplashScreen&&P.SplashScreen.hide()}catch(e){}},300)});
  // Android: nút Back đóng bảng đang mở → về tab Dự báo → thoát
  if(P.App)P.App.addListener('backButton',()=>{const open=[...document.querySelectorAll('.sheet:not(.hidden),#detSheet:not(.hidden)')].pop();
    if(open){open.classList.add('hidden');return}if(S.tab!=='dash'){show('dash');return}P.App.exitApp()});
  // ---- nhắc giờ cá ăn: lên lịch 3 ngày tới, trước khung giờ đẹp nhất 30 phút (chỉ khung ≥ 60%) ----
  const LN=P.LocalNotifications;if(!LN)return;
  let lastKey='';
  async function schedule(force){if(!store.get('bite_notify')||!S.loc)return;
    // chỉ lên lịch lại khi vị trí / loài / dữ liệu / ngày đổi – không gọi qua lại với iOS mỗi lần vẽ tab Dự báo
    const key=[S.loc.lat,S.loc.lon,S.water,S.fish.join(),S.lastUpd,dayStart(Date.now())].join('|');if(!force&&key===lastKey)return;lastKey=key;
    try{const pend=await LN.getPending();if(pend.notifications.length)await LN.cancel({notifications:pend.notifications.map(n=>({id:n.id}))});
      const now=Date.now(),out=[];
      for(let d=0;d<3;d++){const d0=dayStart(now)+d*DAY;const vals=dayEval(d0).map(x=>x.p);const w=bestWindows(vals,d0,now).reduce((m,x)=>!m||x.avg>m.avg?x:m,null);
        if(!w||w.avg<60)continue;const at=d0+w.b*H-30*MIN;if(at<now+5*MIN)continue;
        out.push({id:1000+d,title:'Sắp tới giờ cá ăn đẹp',body:`${pad(w.b)}:00–${pad(w.e%24)}:00 · ${w.avg}% tại ${S.loc.name||'vị trí của bạn'}`,schedule:{at:new Date(at),allowWhileIdle:true}})}
      if(out.length)await LN.schedule({notifications:out})}catch(e){}}
  (function(){const f=renderDash;renderDash=function(){f();const bw=$('bestWins');if(!bw||$('biteBell'))return schedule();
    const on=!!store.get('bite_notify');bw.insertAdjacentHTML('afterend',`<button class="btn ghost sm" id="biteBell" style="margin-top:8px">${on?'🔔 Đang nhắc trước giờ đẹp 30 phút':'🔕 Nhắc tôi trước giờ đẹp 30 phút'}</button>`);schedule()}})();
  document.addEventListener('click',async e=>{const b=e.target.closest('#biteBell');if(!b)return;
    if(store.get('bite_notify')){store.set('bite_notify',false);try{const p=await LN.getPending();if(p.notifications.length)await LN.cancel({notifications:p.notifications.map(n=>({id:n.id}))})}catch(e){}
      b.textContent='🔕 Nhắc tôi trước giờ đẹp 30 phút';toast('Đã tắt nhắc giờ cá ăn');return}
    let perm;try{perm=await LN.requestPermissions()}catch(e){perm={display:'denied'}}
    if(perm.display!=='granted'){toast('Hãy bật thông báo cho Con Nước trong Cài đặt của máy');return}
    store.set('bite_notify',true);b.textContent='🔔 Đang nhắc trước giờ đẹp 30 phút';await schedule(true);toast('Sẽ nhắc trước khung giờ cá ăn đẹp (≥ 60%) trong 3 ngày tới')});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule()});
})();
