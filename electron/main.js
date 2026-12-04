const {app,BrowserWindow,Menu}=require('electron');const path=require('path');
function createWindow(){
  const w=new BrowserWindow({width:1100,height:780,minWidth:360,title:'YOK BELAJAR!',autoHideMenuBar:true,icon:path.join(__dirname,'../build/icon.png'),webPreferences:{contextIsolation:true}});
  Menu.setApplicationMenu(null);
  w.loadFile(path.join(__dirname,'../www/index.html'));
}
app.whenReady().then(createWindow);
app.on('window-all-closed',()=>app.quit());
