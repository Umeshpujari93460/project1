odoo.define('hr_xploria.Menu', function(require) {
    "use strict";

    const Menu = require("web.Menu");
    const AbstractWebClient = require("web.AbstractWebClient");
    const DataImport = require("base_import.import");
    var session = require('web.session');
    const WebSession = require('web.Session');
    const OwlDialog = require('web.OwlDialog');
    var utils = require('web.utils');
    var rpc = require('web.rpc');
    var ajax = require("web.ajax");
    var UserMenu = require('web.UserMenu');
    var config = require('web.config');
    var concurrency = require('web.concurrency');
    var core = require('web.core');
    var time = require('web.time');
    var download = require('web.download');
    var contentdisposition = require('web.contentdisposition');
    var SwitchCompanyMenu = require('web.SwitchCompanyMenu');
    var _t = core._t;
    var _lt = core._lt;
    
    var AbstractFieldBinary = require('web.basic_fields')["AbstractFieldBinary"];

    ajax.rpc = function(url, params, settings) {
        return newjsonRpc(url, 'call', params, settings);
    }

    function newjsonRpc(url, fct_name, params, settings) {
        settings = settings || {};
        return _newgenericJsonRpc(fct_name, params, settings, function(data) {
            return $.ajax(url, _.extend({}, settings, {
                url: url,
                dataType: 'json',
                type: 'POST',
                data: JSON.stringify(data, time.date_to_utc),
                contentType: 'application/json',
                headers:{'custom-header': true}
            }));
        });
    }
        
    function _newgenericJsonRpc (fct_name, params, settings, fct) {
        var shadow = settings.shadow || false;
        delete settings.shadow;
        if (!shadow) {
            core.bus.trigger('rpc_request');
        }
    
        var data = {
            jsonrpc: "2.0",
            method: fct_name,
            params: params,
            id: Math.floor(Math.random() * 1000 * 1000 * 1000)
        };
        var xhr = fct(data);
        var result = xhr.then(function(result) {
            core.bus.trigger('rpc:result', data, result);
            if (result.error !== undefined) {
                if (result.error.data.arguments[0] !== "bus.Bus not available in test mode") {
                    console.debug(
                        "Server application error\n",
                        "Error code:", result.error.code, "\n",
                        "Error message:", result.error.message, "\n",
                        "Error data message:\n", result.error.data.message, "\n",
                        "Error data debug:\n", result.error.data.debug
                    );
                }
                return Promise.reject({type: "server", error: result.error});
            } else {
                return result.result;
            }
        }, function() {
            var reason = {
                type: 'communication',
                error: arguments[0],
                textStatus: arguments[1],
                errorThrown: arguments[2],
            };
            return Promise.reject(reason);
        });
    
        var rejection;
        var promise = new Promise(function (resolve, reject) {
            rejection = reject;
    
            result.then(function (result) {
                if (!shadow) {
                    core.bus.trigger('rpc_response');
                }
                resolve(result);
            }, function (reason) {
                var type = reason.type;
                var error = reason.error;
                var textStatus = reason.textStatus;
                var errorThrown = reason.errorThrown;
                if (type === "server") {
                    if (!shadow) {
                        core.bus.trigger('rpc_response');
                    }
                    if (error.code === 100) {
                        core.bus.trigger('invalidate_session');
                    }
                    reject({message: error, event: $.Event()});
                } else {
                    if (!shadow) {
                        core.bus.trigger('rpc_response_failed');
                    }
                    var nerror = {
                        code: -32098,
                        message: "XmlHttpRequestError " + errorThrown,
                        data: {
                            type: "xhr"+textStatus,
                            debug: error.responseText,
                            objects: [error, errorThrown],
                            arguments: [reason || textStatus]
                        },
                    };
                    reject({message: nerror, event: $.Event()});
                }
            });
        });
    
        // FIXME: jsonp?
        promise.abort = function () {
            rejection({
                message: "XmlHttpRequestError abort",
                event: $.Event('abort')
            });
            if (xhr.abort) {
                xhr.abort();
            }
        };
        promise.guardedCatch(function (reason) { // Allow promise user to disable rpc_error call in case of failure
            setTimeout(function () {
                // we want to execute this handler after all others (hence
                // setTimeout) to let the other handlers prevent the event
                if (!reason.event.isDefaultPrevented()) {
                    core.bus.trigger('rpc_error', reason.message, reason.event);
                }
            }, 0);
        });
        return promise;
    };
    
    DataImport.DataImport.include({
        exit() {
            if (this.res_model == 'employee.profile'){
                this.do_action({
                    type: 'ir.actions.client',
                    tag: 'hr.xploria.candidate.profile.tree.view',
                    target: 'current',
                });
            }
            else if (this.res_model == 'equipment.category'){
                this.do_action({
                    type: 'ir.actions.client',
                    tag: 'hrms.employees.assets.tree.view',
                    target: 'current',
                });
            }
            else{
                this.trigger_up('history_back');
            }
            //return this._super(...arguments);
        },
    });
    
    AbstractWebClient.include({
        start: function() {
            this.set('title_part', {
                "zopenerp": "WE"
            });
            return this._super(...arguments);
        },
    });

    SwitchCompanyMenu.include({
        willStart: function () {
            var self = this;
            return this._super.apply(this, arguments).then(function () {
                self.current_company = session.company_id;  // self.allowed_company_ids[0];
                self.current_company_name = _.find(session.user_companies.allowed_companies, function (company) {
                    return company[0] === self.current_company;
                })[1];
            });
        },
    });

    WebSession.include({
        setCompanies(main_company_id, company_ids) {
            var hash = $.bbq.getState()
            hash.cids = company_ids.sort(function(a, b) {
                if (a === main_company_id) {
                    return -1;
                } else if (b === main_company_id) {
                    return 1;
                } else {
                    return a - b;
                }
            }).join(',');
            utils.set_cookie('cids', hash.cids || String(main_company_id));
            $.bbq.pushState({
                'cids': hash.cids
            }, 0);
            rpc.query({
                model: 'res.users',
                method: 'update_selected_company',
                args: [{
                    'company_id': main_company_id
                }],
            }).then(function(result) {
                location.reload();
            });
        },
    });
    const Dialog = require("web.Dialog");
    
    AbstractFieldBinary.include({
        init: function (parent, name, record) {
        this._super.apply(this, arguments);
        this.fields = record.fields;
        this.useFileAPI = !!window.FileReader;
        this.max_upload_size = session.event_max_file_upload_size || 5 * 1024 * 1024;
        this.accepted_file_extensions = (this.nodeOptions && this.nodeOptions.accepted_file_extensions) || this.accepted_file_extensions || '*';
        if (!this.useFileAPI) {
            var self = this;
            this.fileupload_id = _.uniqueId('o_fileupload');
            $(window).on(this.fileupload_id, function () {
                var args = [].slice.call(arguments).slice(1);
                self.on_file_uploaded.apply(self, args);
            });
        }
    },
    });
    
    UserMenu.include({
        start: function() {
            var self = this;
            var session = this.getSession();
            return this._super.apply(this, arguments).then(function() {
                var $avatar = self.$('.oe_topbar_avatar');
                if (!session.uid) {
                    $avatar.attr('src', $avatar.data('default-src'));
                    return Promise.resolve();
                }
                var topbar_name = session.name;
                if (config.isDebug()) {
                    topbar_name = _.str.sprintf("%s (%s)", topbar_name, session.db);
                    if(session.is_admin == true){
                        setTimeout(function() {
                            self.$('.developerModePrefMenu').replaceWith(`<a class="dropdown-item debugDropdown" href="?debug=">Deactivate the developer mode</a>`);
                        }, 200);
                    }
                }
                else{
                    if(session.is_admin == true){
                        setTimeout(function() {
                            self.$('.developerModePrefMenu').replaceWith(`<a class="dropdown-item debugDropdown" href="?debug=1">Activate the developer mode</a>`);
                        }, 200);
                    }
                }
                if(session.is_admin != true){
                    self.$('.developerModePrefMenu').remove();
                    self.$('.queuedemails').remove();
                    $('.o_menu_sections').remove();
                }
                self.$('.oe_topbar_name').text(topbar_name);
                var avatar_name = self.$('.oe_topbar_name').text().split(' ');
                if (avatar_name.length == 2) {
                    self.$('.oe_avatar_name').text(self.$('.oe_topbar_name').text().split(' ')[0].charAt(0) + self.$('.oe_topbar_name').text().split(' ')[1].charAt(0))
                } else {
                    self.$('.oe_avatar_name').text(self.$('.oe_topbar_name').text().split(' ')[0].charAt(0))
                }
              /*  if(session.is_admin == false){
                    $('.o_menu_apps').remove();
                }*/
            });
        },
        
         _onMenuQueuedemails: function() {
            var self = this;
            self.do_action({
                type: 'ir.actions.act_window',
                name: "Emails",
                res_model: 'mail.mail',
                views: [[false, 'list'], [false, 'form']],
                target:'current',
            });
        },
    });

    Menu.include({
        start: function() {
            return this._super(...arguments);
        },

        //Inherited _onMouseOverMenu to prevent mouseover event which blocked admin_tools sub-menu closing
        _onMouseOverMenu: function(ev) {
            if (config.device.isMobile) {
                return;
            }
            var $target = $(ev.currentTarget);
            var $opened = $target.siblings('.show');
        },

        _updateMenuBrand(brandName) {
            if (session.primary_color != '#000000' && session.secondary_color != '#000000') {
                document.documentElement.style.setProperty('--color-primary-dft', session.primary_color);
                document.documentElement.style.setProperty('--color-primary-drk', session.secondary_color);
                document.documentElement.style.setProperty('--color-primary-lit', session.secondary_color);
                document.documentElement.style.setProperty('--color-primary-xlt', session.secondary_color);
            }
            rpc.query({ 
			     model: 'res.company', 
			     method: 'get_user_company_logo', 
			     args:[],
			}).then(function(result){
					if(result){
						var site_logo='';
						site_logo=result;
						if(site_logo=="hr_xploria/static/src/img/company_placeholder.png") {
							//when logo_web is null or placeholder image we show ad_astra logo
							$('.o_menu_brand').empty().append(`<a href="javascript:;" class="site-logo"><img class="site_logo_img" src="hr_xploria/static/src/img/WeXploriaLogo.png" alt="Logo" /></a>`);
							$('.o_menu_brand').attr("style","margin-top:-0.19%;margin-right:0px !important;padding-left:0px;");
						}
						else{
							//when logo_web is available we show respective company logo
							/*$('.site_logo_img').removeAttr('src');
							$('.o_menu_brand').empty().append(`<a href="javascript:;" class="site-logo"><img class="site_logo_img"  alt="Logo" ></a>`);
							$('.site_logo_img').attr('src', "data:image/png;base64," + site_logo);*/
							$('.o_menu_brand').empty().append(`<a href="javascript:;" class="site-logo"><img class="site_logo_img" src="hr_xploria/static/src/img/WeXploriaLogo.png" alt="Logo" /></a>`);
							$('.o_menu_brand').attr("style","margin-top:-0.19%;margin-right:0px !important;padding-left:0px;");
						}
				  }
				  else{
					 //when logo_web is null we show ad_astra logo
					 $('.o_menu_brand').empty().append(`<a href="javascript:;" class="site-logo"><img class="site_logo_img" src="hr_xploria/static/src/img/WeXploriaLogo.png" alt="Logo"/></a>`);
					 $('.o_menu_brand').attr("style","margin-top:-0.19%;margin-right:0px !important;padding-left:0px;");
				  }
				  
		          
			});
        },
    });
    
    function session_expired(cm) {
        return {
            display: function () {
                const notif = {
                    type: _t("Session Expired"),
                    message: _t("Your session expired. The current page is about to be refreshed."),
                };
                const options = {
                    buttons: [{
                        text: _t("Ok"),
                        click: () => window.location.reload(true),
                        close: true
                    }],
                };
                cm.show_warning(notif, options);
            }
        };
    }
    core.crash_registry.add('odoo.http.SessionExpiredException', session_expired);
    core.crash_registry.add('werkzeug.exceptions.Forbidden', session_expired);
    
    Dialog.include({
        open: function(options) {
            $('.tooltip').remove(); // remove open tooltip if any to prevent them staying when modal is opened

            var self = this;
            this.appendTo($('<div/>')).then(function() {
                if (self.isDestroyed()) {
                    return;
                }
                self.$modal.find(".modal-body").replaceWith(self.$el);
                self.$modal.attr('open', true);
                self.$modal.removeAttr("aria-hidden");
                self.$modal.find('.modal-dialog').addClass('modal-dialog-centered modal-dialog-scrollable modal-lg') //.css("margin-top", Math.max(0, ($(window).height() - self.$modal.find('.modal-dialog').height()) / 4));
                if (self.$parentNode) {
                    self.$modal.appendTo(self.$parentNode);
                }
                if ($.fn.tooltip.Constructor.VERSION == '5.1.2') {
                    var myModal = new bootstrap.Modal(self.$modal, {
                        keyboard: false,
                        backdrop: self.backdrop,
                        focus: true,
                    });
                    myModal.show();
                } else {
                    self.$modal.modal({
                        show: true,
                        backdrop: self.backdrop,
                    });
                }
                self._openedResolver();
                if (options && options.shouldFocusButtons) {
                    self._onFocusControlButton();
                }
                // Notifies OwlDialog to adjust focus/active properties on owl dialogs
                OwlDialog.display(self);
            });
            setTimeout(function() {
                if (self.$modal) {
                    self.$modal.find(".modal-body").find('input[type=text]:visible:first').focus();
                    self.$modal.find(".modal-body").find('select:visible:first').focus();
                }
            }, 200);
            return self;
        },
    });

});

function capitalizeFunction(event){
    $(event.currentTarget).val($(event.currentTarget).val().charAt(0).toUpperCase() + $(event.currentTarget).val().slice(1));
}

function capitalizeTheFirstLetterOfEachWord(event) {
   if (window.event)    
   {    
      var charCode = window.event.keyCode;    
   }    
   else if (e)   
   {    
      var charCode = e.which;    
   }    
   else { return true; } 
   if($(event.currentTarget).attr('allow_spl')){
      var charStr = String.fromCharCode(charCode);
      if(charStr == "&" || charStr == "," || charStr == ":" || charStr == "-" || charStr == "/" || charStr == "\\" || charStr == "'" || charStr == '"'){
         return true;
      }
   }   
   if ((charCode > 64 && charCode < 91) || (charCode > 96 && charCode < 123) || (charCode === 32)){
       var ele = $(event.currentTarget);
       setTimeout(function(){
           var target = event.target;
           var position = target.selectionStart;
           var separateWord = ele.val().split(' ');
           for (var i = 0; i < separateWord.length; i++) {
              separateWord[i] = separateWord[i].charAt(0).toUpperCase() +
              separateWord[i].substring(1);
           }
           if($(event.currentTarget).attr('bank_name') == 'true'){
                ele.val($(event.currentTarget).val().toUpperCase());
                target.selectionEnd = position;
           }
           else{
                ele.val(separateWord.join(' '));    
                target.selectionEnd = position;
           }
       },0);
   } 
   else  
   {    
      return false;    
   } 
};

function ValidateEmailKeyUp(event) 
{
  if (/^([\w\.\-]+)@(?!\d+\b)([\w\.\-]+)((\.(\w){2,6})+\s*?)$/.test($(event.currentTarget).val())){
    $(event.currentTarget).removeClass('border-danger')
    return (true)
  }
  else{
    $(event.currentTarget).addClass('border-danger')
  }
};

function isNumericKey(e) {
    if (window.event) {
        var charCode = window.event.keyCode;
    } else if (e) {
        var charCode = e.which;
    } else {
        return true;
    }
    if (charCode != 46 && charCode > 31 && (charCode < 48 || charCode > 57) && (charCode != 45)) {
        return false;
    }
    var charStr = String.fromCharCode(charCode);
    if($(e.currentTarget).attr('percentage_field')){
        if(charCode == 46 || charStr == '.'){
            if ($(e.currentTarget).val().split('.').length > 1) {
                return false;
            }
            else{
                return true;
            }
        }
    }
    if (charCode == 46 || charStr == '-') {
        return false;
    }
    if($(e.currentTarget).attr('follow_pattern_code')){
        var pattern_limit = $(e.currentTarget).attr('mobile_pattern_code')+' ';
        var mobile_array = $(e.currentTarget).val().replace($(e.currentTarget).attr('mobile_pattern_code'),'').trim().split(' ');
        
        //Preventing Country Code from Manipulating on Input
        if(e.currentTarget.selectionStart < ($(e.currentTarget).attr('mobile_pattern_code')+' ').length){
            e.currentTarget.selectionStart = ($(e.currentTarget).attr('mobile_pattern_code')+' ').length;
            e.preventDefault();
        }
        else if(mobile_array.length > 1){
            //Preventing User Input in the pattern break
            if(mobile_array[0].length == 5 && e.currentTarget.selectionStart < pattern_limit.length+5){
                e.preventDefault();
            }
            if(e.currentTarget.selectionStart == (pattern_limit.length)+5){
                e.preventDefault();
            }
        }
        else{
            if(e.currentTarget.selectionStart == 0){
                $(e.currentTarget).val('');
                $(e.currentTarget).val($(e.currentTarget).attr('mobile_pattern_code')+' ',$(e.currentTarget).val());
            }
            if($(e.currentTarget).val().replace($(e.currentTarget).attr('mobile_pattern_code'),'').trim().length == 5 && mobile_array.length <= 1){
                $(e.currentTarget).val($(e.currentTarget).val()+' ');
            }
            else{
                return true;
            }
        }
    }
    else{
        return true;
    }
};

function preventEditCountryCode(e){
    if($(e.currentTarget).attr('follow_pattern_code')){
        var pattern_limit = $(e.currentTarget).attr('mobile_pattern_code')+' ';
        var mobile_array = $(e.currentTarget).val().replace($(e.currentTarget).attr('mobile_pattern_code'),'').trim().split(' ');
        
        if((e.keyCode == 8 || e.keyCode == 46 ) && e.currentTarget.selectionStart <= ($(e.currentTarget).attr('mobile_pattern_code')+' ').length){
            e.currentTarget.selectionStart = ($(e.currentTarget).attr('mobile_pattern_code')).length + 1;
            e.preventDefault();
        }
        //Preventing backspace action on pattern break
        if((e.keyCode == 8 ) && (e.currentTarget.selectionStart == (pattern_limit.length)+6) && ($(e.currentTarget).val().replace($(e.currentTarget).attr('mobile_pattern_code'),'').trim().length > 5) ){
            e.preventDefault();
        }
        //Preventing delete action on pattern break
        if((e.keyCode == 46 ) && (e.currentTarget.selectionStart == (pattern_limit.length)+5) && ($(e.currentTarget).val().replace($(e.currentTarget).attr('mobile_pattern_code'),'').trim().length > 5) ){
            e.preventDefault();
        }
        //Applying Pattern When user performs action on inbetween pattern blocks
        if(!(e.keyCode > 36 && e.keyCode < 41 ) && mobile_array.length <= 1){
            if($(e.currentTarget).val().replace($(e.currentTarget).attr('mobile_pattern_code'),'').trim().length > 5){
                $(e.currentTarget).val($(e.currentTarget).attr('mobile_pattern_code')+' '+$(e.currentTarget).val().replace($(e.currentTarget).attr('mobile_pattern_code'),'').trim().slice(0,5)+' '+$(e.currentTarget).val().replace($(e.currentTarget).attr('mobile_pattern_code'),'').trim().slice(6));
            }
        }
        //Allowing access to Arrow Keys
        if((e.keyCode > 36 && e.keyCode < 41 ) && (e.currentTarget.selectionStart == (pattern_limit.length)+6) && ($(e.currentTarget).val().replace($(e.currentTarget).attr('mobile_pattern_code'),'').trim().length <= 5) ){
            $(e.currentTarget).val($(e.currentTarget).val().trim());
        }
        //Adding Glow for Min Length
        $(e.currentTarget).attr('minlength',8);
        var minLength = parseInt($(e.currentTarget).attr('minlength'))+parseInt($(e.currentTarget).attr('mobile_pattern_code').length) + 2
        $(e.currentTarget).attr('minlength',minLength);
    }
    else{
        return true;
    }
};

function isNumericPaste(event){
    if (event.type == "paste") {
        var clipboardData = event.clipboardData || window.clipboardData;
        var pastedData = clipboardData.getData('Text');
        if (isNaN(pastedData.replace(' ','').trim())) {
          event.preventDefault();
        } else {
          if($(event.currentTarget).attr('follow_pattern_code')){
                curr_event = $(event.currentTarget)
                setTimeout(function(){
                    var string_1 = curr_event.val().replace(curr_event.attr('mobile_pattern_code'),'').trim().replace(' ','').slice(0,5);
                    var string_2 = curr_event.val().replace(curr_event.attr('mobile_pattern_code'),'').trim().replace(' ','').slice(5);
                    curr_event.val(curr_event.attr('mobile_pattern_code')+' '+string_1+' '+string_2)
                },50);
          } 
          else{
            return;
          }
        }
    }
};

function validate_fileupload(fileName)
{
	if(fileName !=''){
		var allowed_extensions = new Array("jpg","png","jpeg","pdf");
	    var file_extension = fileName.split('.').pop().toLowerCase(); // split function will split the filename by dot(.), and pop function will pop the last element from the array which will give you the extension as well. If there will be no extension then it will return the filename.
	
	    for(var i = 0; i <= allowed_extensions.length; i++)
	    {
	        if(allowed_extensions[i]==file_extension)
	        {
	            return true; // valid file extension
	        }
	    }
	}
	else{
    return false;
	}
};

function validate_Imageupload(image_file)
{
    if(image_file !=''){
        var allowed_extensions = new Array("jpg","png","jpeg");
        var image_file_extension = image_file.split('.').pop().toLowerCase(); // split function will split the filename by dot(.), and pop function will pop the last element from the array which will give you the extension as well. If there will be no extension then it will return the filename.
    
        for(var i = 0; i <= allowed_extensions.length; i++)
        {
            if(allowed_extensions[i]==image_file_extension)
            {
                return true; // valid file extension
            }
        }
    }
    else{
        return false;
    }
};

function ValidateEmail(mail) 
{
 if (/^([\w\.\-]+)@(?!\d+\b)([\w\.\-]+)((\.(\w){2,6})+\s*?)$/.test(mail))
  {
    return (true)
  }
    return (false)
};

function getBusinessDatesCount (startDate, endDate) {
  let count = 0;
  let curDate = +startDate;
  while (curDate <= +endDate) {
    const dayOfWeek = new Date(curDate).getDay();
    const isWeekend = (dayOfWeek === 6) || (dayOfWeek === 0);
    if (!isWeekend) {
      count++;
    }
    curDate = curDate + 24 * 60 * 60 * 1000
  }
  return count;
}

function getSundayDatesCount (startDate, endDate) {
  let count = 0;
  let curDate = +startDate;
  while (curDate <= +endDate) {
    const dayOfWeek = new Date(curDate).getDay();
    const isWeekend = (dayOfWeek === 0);
    if (!isWeekend) {
      count++;
    }
    curDate = curDate + 24 * 60 * 60 * 1000
  }
  return count;
}

function MonthDifference(d1, d2) {
    var months;
    months = (d2.getFullYear() - d1.getFullYear()) * 12;
    months -= d1.getMonth();
    months += d2.getMonth();
    return months <= 0 ? 0 : months;
};

//Useful When a field requires Alpha Numeric Value without Special Character
function isCharacterNumericKey(event){
	if (window.event) {
        var charCode = window.event.keyCode;
    } else if (e) {
        var charCode = e.which;
    } else {
        return true;
    }
    var charStr = String.fromCharCode(charCode);
    if($(event.currentTarget).attr('allow_spl')){
      if(charStr == "&" || charStr == "," || charStr == ":" || charStr == "-" || charStr == "/" || charStr == "\\" || charStr == "'" || charStr == '"'){
         return true;
      }
   }
    if (charStr == '-') {
    	return false;
  	}
    if ((charCode > 64 && charCode < 91) || (charCode > 96 && charCode < 123) || (charCode === 32)){ 
       return true;    
    }
    else{
		if (charCode != 46 && charCode > 31 && (charCode < 48 || charCode > 57) && (charCode != 45)) {
	        return false;
	    }
	    if (charCode == 46) {
	    	return false;
	  	}
  	}
  	return true;
};

function isCharacterNumericPaste(event){
	if (event.type == "paste") {
	    var clipboardData = event.clipboardData || window.clipboardData;
	    var pastedData = clipboardData.getData('Text');
		var name_pattern = new RegExp("^[a-zA-Z0-9]+$")
	    if (name_pattern.test(pastedData)) {
	      return true;
	
	    } else {
	      event.preventDefault();
	    }
  }
};

function isCharacterKey(e)   
{    
   if (window.event)    
   {    
      var charCode = window.event.keyCode;    
   }    
   else if (e)   
   {    
      var charCode = e.which;    
   }    
   else { return true; }    
   if ((charCode > 64 && charCode < 91) || (charCode > 96 && charCode < 123) || (charCode === 32))    
       return true;    
   else  
   {    
      return false;    
   }           
};

function isCharacterPaste(event){
	if (event.type == "paste") {
	    var clipboardData = event.clipboardData || window.clipboardData;
	    var pastedData = clipboardData.getData('Text');
		var name_pattern = new RegExp("^[a-zA-Z ][a-zA-Z ]*$")
		var name_spl_pattern = new RegExp("^[a-zA-Z ,:&-/\\\\']*$")
	    if (name_pattern.test(pastedData)) {
	      return true;
	
	    }
	    else if($(event.currentTarget).attr('allow_spl')){
		   if (name_spl_pattern.test(pastedData)  || new RegExp('^[a-zA-Z ,:&-/\\\\"]*$').test(pastedData)) {
		      return true;
		   }
		   else {
		      event.preventDefault();
		    }
		}
	     else {
	      event.preventDefault();
	    }
  }
};

function allCaps(event){
    /*var target = event.target;
    var position = target.selectionStart;
    $(event.currentTarget).val($(event.currentTarget).val().toUpperCase());
    target.selectionEnd = position;*/
    if (window.event)    
    {    
      var charCode = window.event.keyCode;    
    }    
    else if (e)   
    {    
      var charCode = e.which;    
    }    
    else { return true; }
    if(charCode == 17){
        $(event.currentTarget).attr('ctrlKey',true);
    }
    var charStr = String.fromCharCode(charCode);
    var ele = $(event.currentTarget);
    setTimeout(function(){
        if(ele.attr('ctrlKey') == 'true' && (charStr == "A" || charStr == "C")){
           ele.attr('ctrlKeyCombo',true);
        }
        else{
            ele.attr('ctrlKeyCombo',false);
        }
        
        if (((charCode > 64 && charCode < 91) || (charCode > 96 && charCode < 123) || (charCode === 32)) && ele.attr('ctrlKeyCombo') != 'true'){
            var target = event.target;
            var position = target.selectionStart;
            ele.val(ele.val().toUpperCase());
            target.selectionEnd = position;
        } 
        else  
        {  
          return false;    
        }
    },20);
};

function ValidatePersonName(name)
{	
	var name_pattern = new RegExp("^[a-zA-Z ][a-zA-Z0-9 ]*$");
	
	if (name != ''){
		if(name_pattern.test(name))
		{
			return (true)
		}
	}
	return (false)

};

function allow_tab_key(event){
    if (window.event) {
        var charCode = window.event.keyCode;
    } else if (e) {
        var charCode = e.which;
    } else {
        return true;
    }
    if(charCode == 9){
      return true;
    }
    else{
        return false;
    }
};

function dict_table_generator(hearder, body, keys, source) {
    var body_rows = "",
        hearder_row = "";
    var padding = hearder.length;
    hearder.forEach(function(i, e) {
        hearder_row += "<th>" + i + "</th>";
    });
    body.forEach(function(row, i) {
        var body_row = "";
        for (var i = 0; i < padding; i++) {
            if (source == 'action_employee_submitted_leave_data') {
                if (i == 0) {
                    body_row += `<td><input style="margin-left:15px;margin-top: -8px;" id="employee_leave_id" class="form-check-input actions_employee_submitted_input" data-id=` + row[keys[i]] + ` type="checkbox"/></td>`;
                } else if (i == 6) {
                    body_row += `<td style="text-align:center">` + row[keys[i]] + `</td>`;
                } else {
                    body_row += "<td>" + row[keys[i]] + "</td>";
                }
            } else if (source == 'action_employee_pending_leave_data') {
                if (i == 0) {
                    body_row += `<td><input style="margin-left:15px;margin-top: -8px;" id="employee_leave_id" class="form-check-input actions_employee_submitted_input" data-id=` + row[keys[i]] + ` type="checkbox"/></td>`;
                } 
                else if (i == 1) {
					body_row += "<td class='navigate_leave_form' style='text-decoration: underline;cursor:pointer;' data_id=" + row[keys[0]] + ">" + row[keys[i]] + "</td>";
				}
				else if (i == 7) {
                    body_row += `<td style="text-align:center">` + row[keys[i]] + `</td>`;
                } else if (i == 9) {
                    body_row += `<td><span class="aui-icon aui-icon-small aui-iconfont-like approve_leave_row text-success" data-id=` + row[keys[0]] + ` style="--aui-icon-size:20px !important;margin-top:0px !important;cursor:pointer;"></span><span class="aui-icon aui-icon-small aui-iconfont-like reject_leave_row text-danger" data-id=` + row[keys[0]] + ` style="transform: rotate(180deg);--aui-icon-size:20px !important;margin-top:0px !important;cursor:pointer;"></span></td>`;
                } 
                else {
                    body_row += "<td>" + row[keys[i]] + "</td>";
                }
            } else if (source == 'action_employee_pending_exit_data') {
                if (i == 0) {
                    body_row += `<td><input style="margin-left:15px;margin-top: -8px;" id="employee_leave_id" class="form-check-input actions_employee_submitted_input" data-id=` + row[keys[i]] + ` type="checkbox"/></td>`;
                } else if (i == 6) {
                    if (row[keys[5]] != 'Revoke Submitted')
                        {body_row += `<td><span class="aui-icon aui-icon-small aui-iconfont-like approve_exit_row text-success" data-id=` + row[keys[0]] + ` style="--aui-icon-size:20px !important;margin-top:0px !important;cursor:pointer;"></span>&nbsp;&nbsp;<span class="aui-icon aui-icon-small aui-iconfont-like reject_exit_row text-danger" data-id=` + row[keys[0]] + ` style="transform: rotate(180deg);--aui-icon-size:20px !important;margin-top:0px !important;cursor:pointer;"></span></td>`;}
                    if (row[keys[5]] == 'Revoke Submitted')
                        {body_row += `<td><span class="aui-icon aui-icon-small aui-iconfont-like approve_revoke_exit_row text-success" data-id=` + row[keys[0]] + ` style="--aui-icon-size:20px !important;margin-top:0px !important;cursor:pointer;"></span>&nbsp;&nbsp;<span class="aui-icon aui-icon-small aui-iconfont-like reject_exit_row text-danger" data-id=` + row[keys[0]] + ` style="transform: rotate(180deg);--aui-icon-size:20px !important;margin-top:0px !important;cursor:pointer;"></span></td>`;}
                }   
                else {
                    body_row += "<td>" + row[keys[i]] + "</td>";
                }
            } else if (source == 'action_employee_leave_pending_data') {
                if (i == 0) {
                    body_row += `<td><input style="margin-left:15px;margin-top: -8px;" id="employee_id" class="form-check-input actions_employee_pending_input" data-id=` + row[keys[i]] + ` type="checkbox"/></td>`;
                } else if (i == 6) {
                    body_row += `<td style="text-align:center">` + row[keys[i]] + `</td>`;
                } else {
                    body_row += "<td>" + row[keys[i]] + "</td>";
                }
            } else if (source == 'action_employee_leave_approval_data') {
                if (i == 0) {
                    body_row += `<td><input style="margin-left:15px;margin-top: -8px;" id="employee_id" class="form-check-input actions_employee_approval_input" data-id=` + row[keys[i]] + ` type="checkbox"/></td>`;
                } else if (i == 7) {
                    body_row += `<td style="text-align:center">` + row[keys[i]] + `</td>`;
                } else {
                    body_row += "<td>" + row[keys[i]] + "</td>";
                }
            } else if (source == 'action_employee_leave_rejected_table') {
                if (i == 0) {
                    body_row += `<td><input style="margin-left:15px;margin-top: -8px;" id="employee_id" class="form-check-input actions_employee_rejected_input" data-id=` + row[keys[i]] + ` type="checkbox"/></td>`;
                } else if (i == 7) {
                    body_row += `<td style="text-align:center">` + row[keys[i]] + `</td>`;
                } else {
                    body_row += "<td>" + row[keys[i]] + "</td>";
                }
            } else if (source == 'action_employee_leave_details_data') {
                if (i == 6) {
                    if(row[keys[i]] == 'Approved'){
                        body_row += `<td> <span  class="badge bg-success">` + row[keys[i]] + `</span></td>`;
                    }
                    else if(row[keys[i]] == 'Rejected'){
                        body_row += `<td> <span  class="badge bg-danger">` + row[keys[i]] + `</span></td>`;
                    }
                    else{
                        body_row += `<td> <span  class="badge bg-info">` + row[keys[i]] + `</span></td>`;
                    }
                } else {
                    body_row += "<td>" + row[keys[i]] + "</td>";
                }
            } else {
                body_row += "<td>" + row[keys[i]] + "</td>";
            }
        }
        body_rows += "<tr  >" + body_row + "</tr>";
    });
    var table = "<thead>" + hearder_row + "</thead>" +
        "<tbody>" + body_rows + "</tbody>";
    return table;
}


function convertDataURIToBinary(dataURI) {
      var base64Index = dataURI.indexOf(';base64,') + ';base64,'.length;
      var base64 = dataURI.substring(base64Index);
      var raw = window.atob(base64);
      var rawLength = raw.length;
      var array = new Uint8Array(new ArrayBuffer(rawLength));
    
      for(var i = 0; i < rawLength; i++) {
        array[i] = raw.charCodeAt(i);
      }
      return array;
}

function formatBytes(bytes, decimals = 0) {
    if (bytes === 0) return '0 Bytes';

    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];

    const i = Math.floor(Math.log(bytes) / Math.log(k));

    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

function RemoveHTMLTags(s) {
    var pattern = new RegExp("\\<.*?\\>");
    s = new String(s).replace(pattern, "");
    pattern = new RegExp("\\</.*?\\>");
    s = new String(s).replace(pattern, "");
    return s;
}