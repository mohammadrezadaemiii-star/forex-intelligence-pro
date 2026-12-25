#property strict
#property version   "1.00"
#property description "Forex Intelligence Pro - Alpari MT5 DEMO command executor. Disabled by default."

#include <Trade/Trade.mqh>

input string InpExecutionUrl = "https://jpapaabbgfbocivqaryl.supabase.co/functions/v1/mt5-demo-execution";
input string InpBridgeToken = ""; // Set locally in EA inputs. Never commit or share this token.
input bool   InpEnableDemoExecution = false; // Deliberate OFF-by-default safety switch.
input int    InpPollSeconds = 3;
input int    InpHeartbeatSeconds = 15;
input int    InpRequestTimeoutMs = 5000;
input ulong  InpMagicNumber = 26122501;
input double InpMaxVolumeLots = 0.10;
input int    InpMaxOwnOpenPositions = 1;
input int    InpMaxSpreadPoints = 35;
input double InpMaxDailyLossUSD = 25.0;
input double InpFreeMarginReservePct = 50.0;
input int    InpMaxQuoteAgeSeconds = 10;

CTrade trade;
datetime last_poll = 0;
datetime last_heartbeat = 0;
bool busy = false;

string JsonEscape(const string value)
{
   string out = value;
   StringReplace(out, "\\", "\\\\");
   StringReplace(out, "\"", "\\\"");
   StringReplace(out, "\r", "\\r");
   StringReplace(out, "\n", "\\n");
   StringReplace(out, "\t", "\\t");
   return out;
}

string HeaderToken()
{
   return "x-bridge-token: " + InpBridgeToken + "\r\n";
}

bool HttpRequest(const string method, const string url, const string body, string &response, int &status)
{
   char data[];
   char result[];
   string result_headers;
   ArrayResize(data, 0);
   if(method == "POST")
   {
      int copied = StringToCharArray(body, data, 0, WHOLE_ARRAY, CP_UTF8);
      if(copied > 0) ArrayResize(data, copied - 1);
   }
   string headers = HeaderToken() + "Content-Type: application/json\r\n";
   ResetLastError();
   status = WebRequest(method, url, headers, InpRequestTimeoutMs, data, result, result_headers);
   if(status == -1)
   {
      Print("FIP WebRequest failed. MT5 error=", GetLastError(),
            ". Check Tools > Options > Expert Advisors > allowed URL list.");
      response = "";
      return false;
   }
   response = CharArrayToString(result, 0, -1, CP_UTF8);
   return true;
}

bool JsonString(const string object, const string key, string &value)
{
   string needle = "\"" + key + "\"";
   int p = StringFind(object, needle);
   if(p < 0) return false;
   p = StringFind(object, ":", p + StringLen(needle));
   if(p < 0) return false;
   p++;
   while(p < StringLen(object) && (StringGetCharacter(object,p)==' ' || StringGetCharacter(object,p)=='\t')) p++;
   if(p >= StringLen(object) || StringGetCharacter(object,p)!='"') return false;
   p++;
   value = "";
   bool escaped = false;
   for(int i=p; i<StringLen(object); i++)
   {
      ushort c = (ushort)StringGetCharacter(object,i);
      if(escaped)
      {
         if(c=='n') value += "\n";
         else if(c=='r') value += "\r";
         else if(c=='t') value += "\t";
         else value += ShortToString(c);
         escaped = false;
      }
      else if(c=='\\') escaped = true;
      else if(c=='"') return true;
      else value += ShortToString(c);
   }
   return false;
}

bool JsonNumber(const string object, const string key, double &value)
{
   string needle = "\"" + key + "\"";
   int p = StringFind(object, needle);
   if(p < 0) return false;
   p = StringFind(object, ":", p + StringLen(needle));
   if(p < 0) return false;
   p++;
   while(p < StringLen(object) && StringGetCharacter(object,p)==' ') p++;
   int e = p;
   while(e < StringLen(object))
   {
      ushort c=(ushort)StringGetCharacter(object,e);
      if((c>='0' && c<='9') || c=='-' || c=='+' || c=='.' || c=='e' || c=='E') e++;
      else break;
   }
   if(e==p) return false;
   value = StringToDouble(StringSubstr(object,p,e-p));
   return MathIsValidNumber(value);
}

bool NextCommandObject(const string json, int &cursor, string &object)
{
   int arrayPos = StringFind(json, "\"commands\"");
   if(arrayPos < 0) return false;
   if(cursor < arrayPos) cursor = arrayPos;
   int start = StringFind(json, "{", cursor);
   if(start < 0) return false;
   int depth=0;
   bool inString=false, escaped=false;
   for(int i=start; i<StringLen(json); i++)
   {
      ushort c=(ushort)StringGetCharacter(json,i);
      if(inString)
      {
         if(escaped) escaped=false;
         else if(c=='\\') escaped=true;
         else if(c=='"') inString=false;
         continue;
      }
      if(c=='"') inString=true;
      else if(c=='{') depth++;
      else if(c=='}')
      {
         depth--;
         if(depth==0)
         {
            object=StringSubstr(json,start,i-start+1);
            cursor=i+1;
            return true;
         }
      }
   }
   cursor=StringLen(json);
   return false;
}

string CommandComment(const string id)
{
   string compact=id;
   StringReplace(compact,"-","");
   return "FIP-" + StringSubstr(compact,0,20);
}

string LocalGuardKey(const string id)
{
   string compact=id;
   StringReplace(compact,"-","");
   return "FIP_" + IntegerToString((long)AccountInfoInteger(ACCOUNT_LOGIN)) + "_" + StringSubstr(compact,0,24);
}

bool WasHandled(const string id)
{
   return GlobalVariableCheck(LocalGuardKey(id));
}

void MarkHandled(const string id)
{
   GlobalVariableSet(LocalGuardKey(id),(double)TimeCurrent());
}

int OwnOpenPositions()
{
   int count=0;
   for(int i=PositionsTotal()-1;i>=0;i--)
   {
      ulong ticket=PositionGetTicket(i);
      if(ticket==0) continue;
      if((ulong)PositionGetInteger(POSITION_MAGIC)==InpMagicNumber) count++;
   }
   return count;
}

double TodayClosedPnl()
{
   MqlDateTime dt;
   TimeToStruct(TimeCurrent(),dt);
   dt.hour=0; dt.min=0; dt.sec=0;
   datetime from=StructToTime(dt);
   if(!HistorySelect(from,TimeCurrent())) return 0.0;
   double pnl=0.0;
   for(int i=0;i<HistoryDealsTotal();i++)
   {
      ulong deal=HistoryDealGetTicket(i);
      if(deal==0) continue;
      if((ulong)HistoryDealGetInteger(deal,DEAL_MAGIC)!=InpMagicNumber) continue;
      pnl += HistoryDealGetDouble(deal,DEAL_PROFIT);
      pnl += HistoryDealGetDouble(deal,DEAL_SWAP);
      pnl += HistoryDealGetDouble(deal,DEAL_COMMISSION);
   }
   return pnl;
}

bool IsApprovedDemoAccount()
{
   if((long)AccountInfoInteger(ACCOUNT_LOGIN)!=53352047) return false;
   if(AccountInfoString(ACCOUNT_SERVER)!="Alpari-MT5-Demo") return false;
   if((ENUM_ACCOUNT_TRADE_MODE)AccountInfoInteger(ACCOUNT_TRADE_MODE)!=ACCOUNT_TRADE_MODE_DEMO) return false;
   if(AccountInfoString(ACCOUNT_CURRENCY)!="USD") return false;
   return true;
}

void SendHeartbeat()
{
   if(StringLen(InpBridgeToken)<32) return;
   datetime now=TimeCurrent();
   if(last_heartbeat>0 && now-last_heartbeat<MathMax(5,InpHeartbeatSeconds)) return;
   last_heartbeat=now;
   string body="{\\"action\\":\\"heartbeat\\",\\"login\\":\\""+(string)AccountInfoInteger(ACCOUNT_LOGIN)+
      "\\",\\"server\\":\\""+JsonEscape(AccountInfoString(ACCOUNT_SERVER))+
      "\\",\\"currency\\":\\""+JsonEscape(AccountInfoString(ACCOUNT_CURRENCY))+
      "\\",\\"is_demo\\":"+(AccountInfoInteger(ACCOUNT_TRADE_MODE)==ACCOUNT_TRADE_MODE_DEMO ? "true" : "false")+
      ",\\"ea_magic\\":"+(string)InpMagicNumber+
      ",\\"equity\\":"+DoubleToString(AccountInfoDouble(ACCOUNT_EQUITY),2)+
      ",\\"daily_closed_pnl_usd\\":"+DoubleToString(TodayClosedPnl(),2)+
      ",\\"own_open_positions\\":"+(string)OwnOpenPositions()+
      ",\\"terminal_connected\\":"+(TerminalInfoInteger(TERMINAL_CONNECTED) ? "true" : "false")+
      ",\\"execution_enabled\\":"+(InpEnableDemoExecution ? "true" : "false")+
      ",\\"trading_allowed\\":"+((TerminalInfoInteger(TERMINAL_CONNECTED) &&
         TerminalInfoInteger(TERMINAL_TRADE_ALLOWED) && MQLInfoInteger(MQL_TRADE_ALLOWED) &&
         AccountInfoInteger(ACCOUNT_TRADE_ALLOWED)) ? "true" : "false")+"}";
   string response;
   int status=0;
   if(!HttpRequest("POST",InpExecutionUrl,body,response,status) || status<200 || status>=300)
      Print("FIP terminal heartbeat failed. HTTP=",status," response=",response);
}

bool ValidateAndExecute(const string command, string &ackBody)
{
   string id,symbol,side;
   double volume,sl,tp,maxRiskUsd;
   if(!JsonString(command,"id",id) || !JsonString(command,"symbol",symbol) ||
      !JsonString(command,"side",side) || !JsonNumber(command,"volume",volume) ||
      !JsonNumber(command,"stop_loss",sl) || !JsonNumber(command,"take_profit",tp) ||
      !JsonNumber(command,"max_risk_usd",maxRiskUsd))
   {
      ackBody="{\"status\":\"rejected\",\"error_code\":\"INVALID_COMMAND\",\"error_message\":\"Required command fields are missing\"}";
      return false;
   }
   if(WasHandled(id))
   {
      ackBody="{\"status\":\"rejected\",\"error_code\":\"DUPLICATE_LOCAL_GUARD\",\"error_message\":\"Command was already handled by this terminal\"}";
      return false;
   }
   if(!IsApprovedDemoAccount())
   {
      ackBody="{\"status\":\"rejected\",\"error_code\":\"ACCOUNT_NOT_APPROVED_DEMO\",\"error_message\":\"Only the approved Alpari USD demo account is permitted\"}";
      MarkHandled(id);
      return false;
   }
   if(!TerminalInfoInteger(TERMINAL_CONNECTED) || !TerminalInfoInteger(TERMINAL_TRADE_ALLOWED) ||
      !MQLInfoInteger(MQL_TRADE_ALLOWED) || !AccountInfoInteger(ACCOUNT_TRADE_ALLOWED))
   {
      ackBody="{\"status\":\"rejected\",\"error_code\":\"TRADING_DISABLED_OR_DISCONNECTED\",\"error_message\":\"Terminal is disconnected or automated trading is disabled\"}";
      return false;
   }
   if(volume<=0 || volume>InpMaxVolumeLots || volume>0.10)
   {
      ackBody="{\"status\":\"rejected\",\"error_code\":\"VOLUME_LIMIT\",\"error_message\":\"Volume is outside the configured demo limit\"}";
      MarkHandled(id);
      return false;
   }
   if(OwnOpenPositions()>=InpMaxOwnOpenPositions)
   {
      ackBody="{\"status\":\"rejected\",\"error_code\":\"POSITION_LIMIT\",\"error_message\":\"Maximum EA-managed open positions reached\"}";
      return false;
   }
   if(TodayClosedPnl()<=-MathAbs(InpMaxDailyLossUSD))
   {
      ackBody="{\"status\":\"rejected\",\"error_code\":\"DAILY_LOSS_LOCK\",\"error_message\":\"Daily loss limit reached\"}";
      return false;
   }
   if(!SymbolSelect(symbol,true))
   {
      ackBody="{\"status\":\"rejected\",\"error_code\":\"SYMBOL_NOT_FOUND\",\"error_message\":\"Exact broker symbol is not available in Market Watch\"}";
      MarkHandled(id);
      return false;
   }
   MqlTick tick;
   if(!SymbolInfoTick(symbol,tick) || tick.bid<=0 || tick.ask<=0 || tick.ask<tick.bid ||
      (TimeCurrent()-(datetime)tick.time)>InpMaxQuoteAgeSeconds)
   {
      ackBody="{\"status\":\"rejected\",\"error_code\":\"STALE_OR_INVALID_QUOTE\",\"error_message\":\"No fresh valid broker quote\"}";
      return false;
   }
   double point=SymbolInfoDouble(symbol,SYMBOL_POINT);
   int digits=(int)SymbolInfoInteger(symbol,SYMBOL_DIGITS);
   long stopsLevel=SymbolInfoInteger(symbol,SYMBOL_TRADE_STOPS_LEVEL);
   ENUM_SYMBOL_TRADE_MODE tradeMode=(ENUM_SYMBOL_TRADE_MODE)SymbolInfoInteger(symbol,SYMBOL_TRADE_MODE);
   if(tradeMode==SYMBOL_TRADE_MODE_DISABLED || tradeMode==SYMBOL_TRADE_MODE_CLOSEONLY ||
      (tradeMode==SYMBOL_TRADE_MODE_LONGONLY && side=="sell") ||
      (tradeMode==SYMBOL_TRADE_MODE_SHORTONLY && side=="buy"))
   {
      ackBody="{\"status\":\"rejected\",\"error_code\":\"SYMBOL_TRADE_MODE\",\"error_message\":\"Broker currently disallows this order direction\"}";
      MarkHandled(id); return false;
   }
   if(point<=0 || (tick.ask-tick.bid)/point>InpMaxSpreadPoints)
   {
      ackBody="{\"status\":\"rejected\",\"error_code\":\"SPREAD_LIMIT\",\"error_message\":\"Current spread exceeds configured limit\"}";
      return false;
   }
   sl=NormalizeDouble(sl,digits);
   tp=NormalizeDouble(tp,digits);
   double minDistance=(double)stopsLevel*point;
   ENUM_ORDER_TYPE orderType;
   double price;
   if(side=="buy")
   {
      orderType=ORDER_TYPE_BUY; price=tick.ask;
      if(!(sl<price && tp>price) || price-sl<minDistance || tp-price<minDistance)
      {
         ackBody="{\"status\":\"rejected\",\"error_code\":\"INVALID_BUY_STOPS\",\"error_message\":\"Buy SL/TP violates direction or broker stop distance\"}";
         MarkHandled(id); return false;
      }
   }
   else if(side=="sell")
   {
      orderType=ORDER_TYPE_SELL; price=tick.bid;
      if(!(tp<price && sl>price) || sl-price<minDistance || price-tp<minDistance)
      {
         ackBody="{\"status\":\"rejected\",\"error_code\":\"INVALID_SELL_STOPS\",\"error_message\":\"Sell SL/TP violates direction or broker stop distance\"}";
         MarkHandled(id); return false;
      }
   }
   else
   {
      ackBody="{\"status\":\"rejected\",\"error_code\":\"INVALID_SIDE\",\"error_message\":\"Side must be buy or sell\"}";
      MarkHandled(id); return false;
   }
   double step=SymbolInfoDouble(symbol,SYMBOL_VOLUME_STEP);
   double minVol=SymbolInfoDouble(symbol,SYMBOL_VOLUME_MIN);
   double maxVol=SymbolInfoDouble(symbol,SYMBOL_VOLUME_MAX);
   if(step<=0 || minVol<=0 || maxVol<=0)
   {
      ackBody="{\"status\":\"rejected\",\"error_code\":\"INVALID_VOLUME_SPEC\",\"error_message\":\"Broker volume specification unavailable\"}";
      return false;
   }
   volume=MathFloor((volume+1e-10)/step)*step;
   int volDigits=2;
   if(step<0.01) volDigits=3;
   if(step<0.001) volDigits=4;
   volume=NormalizeDouble(volume,volDigits);
   if(volume<minVol || volume>MathMin(maxVol,InpMaxVolumeLots))
   {
      ackBody="{\"status\":\"rejected\",\"error_code\":\"BROKER_VOLUME_RANGE\",\"error_message\":\"Requested volume is below minimum or above broker limit\"}";
      MarkHandled(id); return false;
   }
   if(maxRiskUsd<=0 || maxRiskUsd>AccountInfoDouble(ACCOUNT_EQUITY)*0.005)
   {
      ackBody="{\"status\":\"rejected\",\"error_code\":\"RISK_BUDGET_LIMIT\",\"error_message\":\"Command risk budget exceeds 0.50 percent of current demo equity\"}";
      MarkHandled(id); return false;
   }
   double estimatedSlPnl=0.0;
   if(!OrderCalcProfit(orderType,symbol,volume,price,sl,estimatedSlPnl) ||
      !MathIsValidNumber(estimatedSlPnl) || estimatedSlPnl>=0 ||
      MathAbs(estimatedSlPnl)>maxRiskUsd*1.02)
   {
      ackBody="{\"status\":\"rejected\",\"error_code\":\"BROKER_RISK_CHECK\",\"error_message\":\"Broker-calculated loss at stop exceeds the command risk budget\"}";
      MarkHandled(id); return false;
   }
   double margin=0.0;
   if(!OrderCalcMargin(orderType,symbol,volume,price,margin) || margin<=0 ||
      margin>AccountInfoDouble(ACCOUNT_MARGIN_FREE)*(100.0-InpFreeMarginReservePct)/100.0)
   {
      ackBody="{\"status\":\"rejected\",\"error_code\":\"INSUFFICIENT_FREE_MARGIN\",\"error_message\":\"Order would consume the protected free-margin reserve\"}";
      return false;
   }

   trade.SetExpertMagicNumber(InpMagicNumber);
   trade.SetDeviationInPoints(15);
   trade.SetTypeFillingBySymbol(symbol);
   string comment=CommandComment(id);
   bool sent=false;
   if(side=="buy") sent=trade.Buy(volume,symbol,0.0,sl,tp,comment);
   else sent=trade.Sell(volume,symbol,0.0,sl,tp,comment);
   uint retcode=trade.ResultRetcode();
   ulong orderTicket=trade.ResultOrder();
   ulong dealTicket=trade.ResultDeal();
   double filledVolume=trade.ResultVolume();
   if(sent && (retcode==TRADE_RETCODE_DONE || retcode==TRADE_RETCODE_DONE_PARTIAL) &&
      dealTicket>0 && filledVolume>0.0)
   {
      MarkHandled(id);
      ackBody="{\"status\":\"executed\",\"order_ticket\":\""+(string)orderTicket+
         "\",\"deal_ticket\":\""+(string)dealTicket+"\",\"result\":{\"retcode\":"+(string)retcode+
         ",\"requested_volume\":" + DoubleToString(volume,volDigits) +
         ",\"filled_volume\":" + DoubleToString(filledVolume,volDigits) +
         ",\"estimated_sl_loss_usd\":" + DoubleToString(MathAbs(estimatedSlPnl),2) +
         ",\"risk_budget_usd\":" + DoubleToString(maxRiskUsd,2) +
         ",\"price\":" + DoubleToString(trade.ResultPrice(),digits) + "}}";
      Print("FIP DEMO ORDER CONFIRMED: ",symbol," ",side," ",volume," order=",orderTicket," deal=",dealTicket);
      return true;
   }
   string message=trade.ResultRetcodeDescription();
   ackBody="{\"status\":\"rejected\",\"error_code\":\""+(string)retcode+
      "\",\"error_message\":\""+JsonEscape(message)+"\"}";
   MarkHandled(id);
   Print("FIP DEMO ORDER REJECTED: ",symbol," retcode=",retcode," ",message);
   return false;
}

string PendingAckFile()
{
   return "ForexIntelligence_pending_ack.txt";
}

bool SavePendingAck(const string id, const string ackBody)
{
   int handle=FileOpen(PendingAckFile(),FILE_WRITE|FILE_TXT|FILE_ANSI);
   if(handle==INVALID_HANDLE)
   {
      Print("CRITICAL: cannot persist broker result before acknowledgement. Error=",GetLastError());
      return false;
   }
   FileWriteString(handle,id+"\n"+ackBody+"\n");
   FileFlush(handle);
   FileClose(handle);
   return true;
}

bool SendPendingAck(const string id, const string ackBody)
{
   string body="{\"action\":\"ack\",\"id\":\""+JsonEscape(id)+"\","+StringSubstr(ackBody,1);
   string response;
   int status=0;
   if(!HttpRequest("POST",InpExecutionUrl,body,response,status) || status<200 || status>=300 ||
      StringFind(response,"\"acknowledged\":true")<0)
   {
      Print("FIP acknowledgement pending; result is safely journaled. Command=",id,
            " HTTP=",status," response=",response);
      return false;
   }
   FileDelete(PendingAckFile());
   Print("FIP command acknowledgement confirmed: ",id," ",response);
   return true;
}

bool RetryPendingAck()
{
   if(!FileIsExist(PendingAckFile())) return true;
   int handle=FileOpen(PendingAckFile(),FILE_READ|FILE_TXT|FILE_ANSI);
   if(handle==INVALID_HANDLE)
   {
      Print("FIP cannot read pending acknowledgement journal. Error=",GetLastError());
      return false;
   }
   string id=FileReadString(handle);
   string ackBody=FileReadString(handle);
   FileClose(handle);
   if(StringLen(id)==0 || StringLen(ackBody)==0)
   {
      Print("FIP pending acknowledgement journal is incomplete; queue polling is paused for manual recovery.");
      return false;
   }
   return SendPendingAck(id,ackBody);
}

void Acknowledge(const string id, const string ackBody)
{
   if(!SavePendingAck(id,ackBody))
   {
      Print("CRITICAL: command ",id," has a broker result but its acknowledgement could not be journaled. Do not restart or re-run this command until reconciled.");
      return;
   }
   SendPendingAck(id,ackBody);
}

void PollQueue()
{
   if(busy || !InpEnableDemoExecution) return;
   if(StringLen(InpBridgeToken)<32) { Print("FIP: bridge token is not configured."); return; }
   if(!IsApprovedDemoAccount()) { Print("FIP: blocked - this is not the approved Alpari USD demo account."); return; }
   busy=true;
   if(!RetryPendingAck())
   {
      Print("FIP queue polling paused until the prior broker result is acknowledged.");
      busy=false;
      return;
   }
   string response;
   int status=0;
   string url=InpExecutionUrl+"?limit=1";
   if(!HttpRequest("GET",url,"",response,status) || status<200 || status>=300)
   {
      Print("FIP queue poll failed. HTTP=",status," response=",response);
      busy=false; return;
   }
   int cursor=0;
   string command;
   while(NextCommandObject(response,cursor,command))
   {
      string id,ackBody;
      if(!JsonString(command,"id",id)) continue;
      ValidateAndExecute(command,ackBody);
      Acknowledge(id,ackBody);
   }
   busy=false;
}

int OnInit()
{
   trade.SetExpertMagicNumber(InpMagicNumber);
   EventSetTimer(MathMax(1,InpPollSeconds));
   Print("Forex Intelligence Demo Executor loaded. Automation=",InpEnableDemoExecution,
         ". It will remain idle until explicitly enabled in EA inputs.");
   if(!IsApprovedDemoAccount())
      Print("WARNING: account identity is not the approved Alpari USD demo account. No commands will be processed.");
   return INIT_SUCCEEDED;
}

void OnDeinit(const int reason)
{
   EventKillTimer();
}

void OnTimer()
{
   SendHeartbeat();
   PollQueue();
}

void OnTick()
{
   // Execution is timer-driven; no tick event can create an order by itself.
}
