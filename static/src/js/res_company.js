odoo.define('hr_xploria.company_profile', function (require) {

"use strict";
var core = require('web.core');
var AbstractAction = require('web.AbstractAction');
var rpc = require('web.rpc'); 
var QWeb = core.qweb;
var framework = require('web.framework');
var session = require('web.session');
var ajax = require('web.ajax');

//Company Profile Tree View
var company_profile_tree_view_action = AbstractAction.extend({
 	init : function(parent, options) {
    	var self=this;
    	self._super(parent, options);
		this.filter_dict = options.prev_search_from_form || {};
		this.form_action_id = false;
        ajax.rpc("/web/session/get_session_info", {}).then(function(result) {
            session.max_file_upload_size = result.max_file_upload_size
        });
	},
	events: {
		'click .clear_search':'clear_search',
		'click .check_all':'check_all',
		'click .export_data':'export_data',
		'click .import_data':'import_data',
		'click .create_company_profile':'create_company_profile',
		'click .open_company_form_view':'open_company_form_view',
		'click .company_ftr_search_btn' : 'search_from_company_filter',
		'click .company_ftr_clear_btn' :'clear_company_search_filter',
        'search #company_search_filter': 'click_company_search_filter',
	},
	start: function(){
		var self=this;
		self.$el.empty();
		
		if(!(jQuery.isEmptyObject(self.filter_dict))){
			self.search_data = {'order':'name asc','start':0,'length':10,'search':self.filter_dict};
		}
		else{
			self.search_data = {'order':'name asc','start':0,'length':10};
		}
		rpc.query({ 
		     model: 'res.company', 
		     method: 'get_company_data', 
		     args:[self.search_data],
		}).then(function(result){
			$('.headerKeyAttributes').empty().append(QWeb.render('CompanyTreeHeader'));
			var totalRecords=result.count;
			self.form_action_id = result['form_action_id'];
			self.fields=["name","alias_name","website"];
			var main_search="";
			self.$el.append(QWeb.render('CompanyTreeView',{result:result.data}));
			var company_tree_view_table = self.$el.find('#company_tree_view_table').dataTable({
				paging: true,
				searching:true,
				//responsive: true,
                info:true,
				/*"dom": '<"pull-left"f><"pull-right"l>tip',*/
                "processing": true,
				oLanguage: {
                    sLengthMenu: "_MENU_ Rows",
                    sSearch: "",         
                   "sInfo" : " _START_ - _END_ of _TOTAL_ entries",// text you want show for info section
                    },
                "bLengthChange": false,
                "serverSide": true,
                order: [[ 0, "asc" ]],
                fnRowCallback:function(nRow, aData, iDisplayIndex){
                    return nRow;
                },
                "fnDrawCallback": function(oSettings) {
                    if (totalRecords <= 10) {$('.dataTables_paginate').hide();}
                    else{$('.dataTables_paginate').show();}
                    if(totalRecords == 0){$('.dataTables_info').hide();}
					else{$('.dataTables_info').show();}
                },
                "ajax": function (data, callback, settings) {
    				var searchData={};
    				searchData.start=data.start;
    				searchData.length=data.length;
                	searchData.order=self.fields[data.order[0].column]+' '+data.order[0].dir;
    				var filter_dict={};
    				var dtsr='';
                    if (data.search.value.length > 0){
                    	dtsr=(self.$el.find('#company_search_filter').val()).trim();
                    	var vall=dtsr.split(',');
						var len=vall.length
						$('#company_tree_view_table thead tr:nth-child(2) th :input').each( function () {
			    		   if($($("#"+$(this).attr('id'))).val()){
			    			   filter_dict[$(this).attr('id')]=($($("#"+$(this).attr('id'))).val()).trim();
			    		   }
				    	});
					    filter_dict['global_search_value']=(dtsr).trim();
                         var search_val = data.search.value.replace(/\'/g, "");
                         searchData.search=JSON.stringify(filter_dict);
                    }
					else{
						$('#company_tree_view_table thead tr:nth-child(2) th :input').each( function () {
			    		   if($($("#"+$(this).attr('id'))).val()){
			    			   filter_dict[$(this).attr('id')]=($($("#"+$(this).attr('id'))).val()).trim();
			    		   }
				    	});
					    filter_dict['global_search_value']=(dtsr).trim();
					    searchData.search=JSON.stringify(filter_dict);
					}
                    searchData.search=searchData.search.replace("'", "''");
                    if(self.filter_dict){
    					$("input[aria-controls=company_tree_view_table]").val(self.filter_dict['global_search_value'])
    				}
					rpc.query({ 
    				     model: 'res.company', 
    				     method: 'get_company_data',
    				     args:[searchData],
    				}).then(function(result){
						totalRecords=result.count;    					
    					var resultData={};
    					resultData['draw']=data['draw'];
    					resultData['recordsTotal']=totalRecords;
    					resultData['recordsFiltered']=totalRecords;
    					resultData['data']=result.data;
    					callback(resultData);    					
    				});
    			},		
    			createdRow: function(row, data, index){  
    				if(self.filter_dict){
    					$("input[aria-controls=company_tree_view_table]").val(self.filter_dict['global_search_value'])
    				}
    				if(!$(row).hasClass('company_profile_tree')){
		        		 var renRow=QWeb.render('company_profile_new_row',{res:data});
		            	 var newRow=jQuery.parseHTML(renRow)[1].cells;
		            	 var i=0;
		            	 $(row).find('td').each(function(){
		            		$(this).html(newRow[i].innerHTML);
		            		i++;
		            		if(i==1){
		            			$(this).attr('id',data[3]);
		            			$(this).addClass('open_company_form_view');
		            		}
		            	 }); 
		            	 $(row).attr('id',data[3])
    				}
    				
    				var count=0;
     				$('#company_tree_view_table tfoot tr').appendTo('#company_tree_view_table thead');
     				$('#company_tree_view_table thead tr:nth-child(2) th').each( function () {
						if(!$(this).attr('class') )
						{
     			        //var title = $(this).text();
     			        var filter_value='';
    			        if(self.filter_dict[self.fields[count]]){
    			        	filter_value=self.filter_dict[self.fields[count]];
    			        }
    			        else{
    			        	filter_value="";
    			        }
					   }
     			       count++;
     			    });
    			},
    			deferLoading:totalRecords
			});
			if(result['data'].length<=0){
                var count=0;
 				$('#company_tree_view_table tfoot tr').appendTo('#company_tree_view_table thead');
 				$('#company_tree_view_table thead tr:nth-child(2) th').each( function () {
					if(!$(this).attr('class') )
					{
 			        var title = $(this).text();
 			        var filter_value='';
			        if(self.filter_dict[self.fields[count]]){
			        	filter_value=self.filter_dict[self.fields[count]];
			        }
			        else{
			        	filter_value="";
			        }
					}
 			        count++;
 			    });
 			}
            $("input[aria-controls=company_tree_view_table]").unbind();
            self.$el.find('#company_tree_view_table').DataTable(self.dataTreeTableProp);
			$("input[aria-controls=company_tree_view_table]").bind('keyup', function(event) {
    	   self.filter_dict['global_search_value']=this.value;
    	   company_tree_view_table.fnFilter(this.value);   
		   });
			self.$el.find('.dataTables_filter input').attr("placeholder", "Search...");
			//Removed the existing search box comes with jquery datatable plugin
            self.$el.find('.dataTables_filter input').hide();
            //Removed inbetween gap between searchbox and table
            self.$el.find('#company_tree_view_table_wrapper').find('.row')[0].remove();
            
            //Previous Search Value populated into searchbox
            if(!(jQuery.isEmptyObject(self.filter_dict))){
				self.$el.find('#company_search_filter').val(self.filter_dict)
				self.$el.find('.company_ftr_search_btn').hide();
		    	self.$el.find('.company_ftr_clear_btn').show();
			}
			
            $('#company_search_filter').bind('keyup', function(event) {
                    self.filter_dict = $('#company_search_filter').val();
                    if(self.filter_dict != ''){
					    self.$el.find('.company_ftr_search_btn').hide();
					    self.$el.find('.company_ftr_clear_btn').show();
				    }
				    else{
						self.$el.find('.company_ftr_search_btn').show();
				    	self.$el.find('.company_ftr_clear_btn').hide();
					}
				    var company_tree_view_table = self.$el.find('#company_tree_view_table').DataTable();
	    			company_tree_view_table.search(self.filter_dict).draw();
            });
			
			
		});
	},
	
	search_from_company_filter : function(event){
		var self = this;
		self.filter_dict = self.$el.find('#company_search_filter').val();
		if(self.filter_dict != ''){
		    self.$el.find('.company_ftr_search_btn').hide();
		    self.$el.find('.company_ftr_clear_btn').show();
	    }
	    else{
			self.$el.find('.company_ftr_search_btn').show();
	    	self.$el.find('.company_ftr_clear_btn').hide();
		}
	    var company_tree_view_table = self.$el.find('#company_tree_view_table').DataTable();
	    company_tree_view_table.search(self.filter_dict).draw();
	},
    
    click_company_search_filter: function(event){
        var self = this;
        if($(event.currentTarget).val().trim() == ''){
            self.clear_company_search_filter(event);
        }
    },
	
	clear_company_search_filter :function(event){
		var self=this;
		var filter_dict = {};
		self.$el.find('#company_search_filter').val('');
		self.$el.find('.company_ftr_search_btn').show();
	    self.$el.find('.company_ftr_clear_btn').hide();
	    self.filter_dict = self.$el.find('#company_search_filter').val();
		
        var company_tree_view_table = self.$el.find('#company_tree_view_table').DataTable();
	    company_tree_view_table.search(self.filter_dict).draw();
	},
	
	open_company_form_view: function(event){
		var self= this;
		self.do_action({
			'type': 'ir.actions.client',
			'tag': 'hr.xploria.company.profile.form.view',
			'target': 'current',
			'id': self.form_action_id,
			'form_id' :$(event.currentTarget).closest('tr').attr('id'),
			'previous_search_filter':self.filter_dict,
		});
		sessionStorage.setItem('company_id', JSON.stringify({"id":$(event.currentTarget).closest('tr').attr('id')}));
		self.destroy();
	},
	
	create_company_profile: function(event){
		var self= this;
		self.do_action({
			'type': 'ir.actions.client',
			'tag': 'hr.xploria.company.profile.form.view',
			'target': 'current',
			'id': self.form_action_id,
			'form_id' :false,
			'create': true,
			'previous_search_filter':self.filter_dict,
		});
		self.destroy();
	},
	
	import_data: function(event){
		var self=this;
		self.do_action({
			type:"ir.actions.client",
			tag:"import_customer",
			name:"Import Customer",
			target:"new",
		});
	},
	
	check_all: function(event){
		var check=$('#chk_all').prop('checked');
		$('.chk').prop('checked', !check);
	},
	
	clear_search: function(event){
		var self=this;
		self.filter_dict = {};
		$("input[aria-controls=company_tree_view_table]").val('');
			$('#company_tree_view_table thead tr:nth-child(2) th :input').each( function () {
				$(this).val('');
		});
		var table = self.$el.find('#company_tree_view_table').DataTable();
		table.search('').columns().search( '' ).draw();
		table.order( [[ 1, 'asc' ]] ).draw( false );
	},
	
	export_data: function(event){
		var self = this;
		var selected_rows = self.get_checkbox_selected_ids();
		self.do_action({ 
			'type': 'ir.actions.act_url', 
			'url': '/export_selected_customer?ids='+selected_rows, 
			'nodestroy': true, 
			'target': 'current',
			'ids':selected_rows,
		});
	},
	
	get_checkbox_selected_ids: function(){
		var self=this;	    	
		var selectedIds=[];
		self.$el.find('.chk').each(function(element){
			var element=$(this)[0];
			if(self.$el.find(element).prop('checked')){
				selectedIds.push(element.id);
			}
		});    	
		return selectedIds;
	},

	destroy: function() {
        $('.headerKeyAttributes').empty();
        this._super.apply(this, arguments);
    },
	
});

/////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

//Company Profile Form View
var company_profile_form_view_action = AbstractAction.extend({
	init: function(parent,options){
		var self=this;
		self._super(parent, options);
		options = options || {};
		self.image = false;
		self.image_name = false;
		self.report_header_logo = false;
		self.report_header_logo_name = false;
		self.CompanyId = options.form_id || false;
		self.create = options.create || false;
		self.handle_configuration_error = false;
		self.prev_search_filter_data = options.previous_search_filter || '';
		self.country_code = '+91';
		self.navigate_back_tree_view = false;
		self.is_edit_mode = false;
		self.create = self.create == false ? sessionStorage.getItem('company_id') === null ? self.navigate_back_tree_view = true : self.is_edit_mode = true : true ;

		//Existing Company Form View
		if(self.is_edit_mode){
			var company_session = JSON.parse(sessionStorage.getItem('company_id'));
			self.CompanyId = company_session['id'];
		}
        ajax.rpc("/web/session/get_session_info", {}).then(function(result) {
            session.max_file_upload_size = result.max_file_upload_size
        });
	},

	events: {
		'click #company_form_back':'company_form_back',
		'click #action_save_company_form':'save_company_form',
		'change #company_logo': 'change_company_logo',
		'change #company_report_logo': 'change_company_report_logo',
		'change #company_favicon_img': 'change_company_favicon_img',
		'click .edit_company_favicon':'edit_company_favicon',
		'click .clear_company_favicon_button':'clear_company_logo',
		'blur #company_zip':'company_zipcode_change',
		'change .res_employee_tabs_select': 'change_res_employee_tabs_select',
		'click #delete_company_profile_form':'delete_company',
		'change #res_company_ifsc_code': 'change_res_company_ifsc_code',
		'click .duplicate_admin_data_company_profile_form': 'click_duplicate_admin_data_company_profile_form',
	},

	start: function(){
		var self=this;
		self.$el.empty();
		// New Company or Existing Company Form View Would Follow If Block
		// New Company Refresh or Reload Would Follow Else Block
		if(! (self.navigate_back_tree_view)){
			self.dpds = [{'model': 'res.country.state','fields': ["id", "name"],'filter': 'name','operator': 'ilike','elementId': '#corres_addr_state','event': ['keyup'],'sorting_field': ["id"],},
						{'model': 'res.country','fields': ["id", "name"],'filter': 'name','operator': 'ilike','elementId': '#corres_addr_country','event': ['keyup'],'sorting_field': ["id"],},
						{'model': 'res.currency','fields': ["id", "name"],'filter': 'name','operator': 'ilike','elementId': '#company_currency_id','event': ['keyup'],'sorting_field': ["id"],},
	                     ];
			rpc.query({
				model: 'res.company',
				method: 'get_company_details',
				args : [{'company_id':parseInt(self.CompanyId)}],
			}).then(function(result){
				var company_data = result['company_obj'];
				$('.headerKeyAttributes').empty().append(QWeb.render('CompanyFormHeader',{ data: company_data}));
				$('.headerKeyAttributes .company_breadcrumb_data').text(company_data['name']);
				self.$el.append(QWeb.render('CompanyProfileForm',{ data: company_data, company_date_formats:result['company_date_format'],company_sequence_details:result['company_sequence_details'],session:session}));
				self.dpd_load(company_data);
				self.image_name = company_data['company_logo_name'] || '';
				if(company_data['company_logo'] != false){
				   self.image = company_data['company_logo'];
				}
				if(!(self.image)){
					self.$el.find('.company_demo_logo').removeAttr('src');
					self.$el.find('.company_demo_logo').attr('src', "hr_xploria/static/src/img/company_placeholder.png");
					self.image = "hr_xploria/static/src/img/company_placeholder.png";
					self.image_name = "company_placeholder.png";
				} else {
					self.$el.find('.company_demo_logo').removeAttr('src');
					self.$el.find('#nonemptyCompanyImageDataLabel').text(self.image_name);
					self.$el.find('.company_demo_logo').attr('src', "data:image/png;base64," + self.image);
				}
				self.report_header_logo_name = company_data['report_header_logo_name'] || '';
				if(company_data['report_header_logo'] != false){
				   self.report_header_logo = company_data['report_header_logo'];
				}
				if(!(self.report_header_logo)){
					self.$el.find('.company_report_header_logo').removeAttr('src');
					self.$el.find('.company_report_header_logo').attr('src', "hr_xploria/static/src/img/company_placeholder.png");
					self.report_header_logo = "hr_xploria/static/src/img/company_placeholder.png";
					self.report_header_logo_name = "company_placeholder.png";
				} else {
					self.$el.find('.company_report_header_logo').removeAttr('src');
					self.$el.find('#nonemptyCompanyReportImageDataLabel').text(self.report_header_logo_name);
					self.$el.find('.company_report_header_logo').attr('src', "data:image/png;base64," + self.report_header_logo);
				}
				if(company_data['favicon']){
					self.$el.find('.company_favicon_img').removeAttr('src');
					self.$el.find('.company_favicon_img').attr('src', "data:image/png;base64,"+company_data['favicon']);
				}
				if(result['label_data'] && result['label_data'].length > 0){
					result['label_data'].forEach(function(item){
						if(item[2] == 'label'){self.$el.find('#'+item[0]).text(item[1]);}
						else{self.$el.find('#'+item[0]).attr('style','display:none !important;');}
					});
				}
				if(self.CompanyId){
					$('.delete_company_profile_header').show();
				}
			});
		}
		else{
			setTimeout(function(){
				self.do_action({
					type: 'ir.actions.client',
					tag: 'hr.xploria.company.profile.tree.view',
					target: 'current',
				});
			},0);
		}
	},

	clear_company_logo:function(event){
		var self = this;
		self.$el.find('.company_favicon_img').removeAttr('src');
		self.$el.find('.company_favicon_img').attr('src', "/web/static/src/img/favicon.ico");
	},

	edit_company_favicon :function(event){
		//console.log('Inside Edit')
		var self=this;
		self.$el.find('#company_favicon_img').click();
	},

	change_company_favicon_img : function(event){
		//console.log('Inside change')
		var self = this;
            var fileName = $(event.currentTarget).val().split("\\").pop();
            self.$el.find(".upload_company_favicon_warning").removeClass('text-danger');
            var file = $(event.currentTarget).prop('files')[0];
            var reg = /(.*?)\.(pdf|jpg|jpeg|png)$/i;
            if(file.name.match(reg)){
                self.$el.find(".upload_company_favicon_warning").removeClass('text-danger');
				if (fileName){
	                var reader = new FileReader();
	                reader.readAsDataURL(file);
	                reader.onload = function(upload) {
	                    if (upload.total <= session.max_file_upload_size) {
	                        self.$el.find(".upload_company_favicon_warning").removeClass('text-danger');
	                        var uploaded_file = upload.target.result.split(',')[1];
							var uploaded_file_name = file.name;
							self.$el.find('#nonemptyCompanyImageDataLabel').text(uploaded_file_name);
	                        self.$el.find('.company_favicon_img').removeAttr('src');
	                        self.$el.find('.company_favicon_img').attr('src', "data:image/png;base64," + uploaded_file);
	                        self.$el.find('.company_favicon_img').attr('data',uploaded_file);
	                    } else {
	                        self.$el.find(".upload_company_favicon_warning").addClass('text-danger');
	                    }
	                };
	            }
            } else {
                self.$el.find(".upload_company_favicon_warning").addClass('text-danger');
            }
	},

	change_company_report_logo: function (event){
		var self = this;
        var fileName = $(event.currentTarget).val().split("\\").pop();
        self.$el.find(".upload_company_report_logo_warning").removeClass('text-danger');
        var file = self.$(event.currentTarget).prop('files')[0];
        if(validate_fileupload(fileName)){
            self.$el.find(".upload_company_report_filetype_warning").removeClass('text-danger');
			if (fileName){
	            var reader = new FileReader();
	            reader.readAsDataURL(file);
	            reader.onload = function(upload) {
	                if (upload.total <= session.max_file_upload_size) {
	                    self.$el.find(".upload_company_report_logo_warning").removeClass('text-danger');
	                    self.report_header_logo = upload.target.result.split(',')[1];
						self.report_header_logo_name = file.name;
						self.$el.find('#nonemptyCompanyReportImageDataLabel').text(self.report_header_logo_name);
	                    self.$el.find('.company_report_header_logo').removeAttr('src');
	                    self.$el.find('.company_report_header_logo').attr('src', "data:image/png;base64," + self.report_header_logo);
	                } else {
	                    self.$el.find(".upload_company_report_logo_warning").addClass('text-danger');
	                }
	            };
	        }
        } else {
	        self.$el.find(".upload_company_report_filetype_warning").addClass('text-danger');
	    }
	},

	change_company_logo: function (event){
		var self = this;
        var fileName = $(event.currentTarget).val().split("\\").pop();
        self.$el.find(".upload_company_logo_warning").removeClass('text-danger');
        var file = self.$(event.currentTarget).prop('files')[0];
        if(validate_fileupload(fileName)){
            self.$el.find(".upload_company_filetype_warning").removeClass('text-danger');
			if (fileName){
	            var reader = new FileReader();
	            reader.readAsDataURL(file);
	            reader.onload = function(upload) {
	                if (upload.total <= session.max_file_upload_size) {
	                    self.$el.find(".upload_company_logo_warning").removeClass('text-danger');
	                    self.image = upload.target.result.split(',')[1];
						self.image_name = file.name;
						self.$el.find('#nonemptyCompanyImageDataLabel').text(self.image_name);
	                    self.$el.find('.company_demo_logo').removeAttr('src');
	                    self.$el.find('.company_demo_logo').attr('src', "data:image/png;base64," + self.image);
	                }
	                else{
	                    self.$el.find(".upload_company_logo_warning").addClass('text-danger');
	                }
	            };
	        }
        }
        else{
	        self.$el.find(".upload_company_filetype_warning").addClass('text-danger');
	    }
	},

	/*click_delete_favicon: function(event){
		$(event.currentTarget).parents('.separateDocContent').remove();
		$('.companyFavIcon_warning').removeClass("text-danger");
    },

	dragPreventDefault: function(event){
        var self = this;
        event.preventDefault();
        event.stopPropagation();
        if(event.type == 'drop'){
			self.change_company_favicon(event, event.originalEvent.dataTransfer.files);
        }
    },

	change_company_favicon : function(event,ipfiles=[]){
		var self = this;
		$(event.currentTarget).parents('.companyFavIconDiv').find('.companyFavIcon_warning').show();
        $(event.currentTarget).parents('.companyFavIconDiv').find(".companyFavIcon_warning").removeClass("text-danger");
        if(ipfiles && ipfiles.length){
            var files = ipfiles;
        }
        else{
            var files = $(event.currentTarget).prop('files');
        }
        var total_length = $(event.currentTarget).parents('.companyFavIconDiv').find('.separateDocContent').length + files.length;
        if(files && files.length == 1 && total_length == 1){
			$.each(files, function (i) {
                var data = {};
                var reg = /(.*?)\.(pdf|jpg|jpeg|png|ico)$/i;
                if(files[i].name.match(reg)){
                    $(event.currentTarget).parents('.companyFavIconDiv').find('.companyFavIcon_warning').removeClass("text-danger");
                    var reader = new FileReader();
                    reader.readAsDataURL(files[i]);
                    reader.onload = function(upload) {
                        if (upload.total <= session.max_file_upload_size) {
                            $(event.currentTarget).parents('.companyFavIconDiv').find('.companyFavIconDocRows').show();
        					$(event.currentTarget).parents('.companyFavIconDiv').find(".companyFavIcon_warning").removeClass("text-danger");
                            data['file_name'] = files[i].name;
                            data['file_type'] = files[i].name.trim().split('.').at(-1).trim();
                            data['file_size'] = formatBytes(files[i].size,2)//((files[i].size/1000)/1000).toFixed(2);
                            data['file'] =  upload.target.result.split(',')[1];
                            data['model'] = 'res.company';
                            $(event.currentTarget).parents('.companyFavIconDiv').find('.companyFavIconDocRowsUl').append(QWeb.render('separateViewFavicon', {'res':data,'isDelVis':true}))
                        }
                        else{
                            $(event.currentTarget).parents('.companyFavIconDiv').find('.companyFavIcon_warning').addClass("text-danger");
                        }
                   }
               }
               else{
                    $(event.currentTarget).parents('.companyFavIconDiv').find('.companyFavIcon_warning').addClass("text-danger");
                }
            });
		}
		else{
            $(event.currentTarget).parents('.companyFavIconDiv').find('.companyFavIcon_warning').addClass("text-danger");
        }
	},

	click_view_favicon : function(event) {
			var self = this;
			var currentEle = $(event.currentTarget);
			var modelName = '';
			var fileNameAttr = '';
			var args = {};
			if(currentEle.attr('model') == 'res.company'){
				modelName = 'res.company',
				args = {'doc_id': parseInt(currentEle.attr('data_id')),'doc_name':'favicon'};
			}
			else{
				modelName = 'employee.profile';
				args = {'doc_id': parseInt(currentEle.attr('data_id')),'doc_name':'signed_offer_letter'};
			}
			fileNameAttr = currentEle.hasClass('view_separateViewDocs') ? 'file_name' : 'data_file_name';
			if ($(event.currentTarget).attr('data') == undefined || $(event.currentTarget).attr('data') == 'false') {
				rpc.query({
					model: modelName,
					method: 'get_document_file_data',
					args: [args],
				}).then(function(result) {
					currentEle.attr('data', result['attachment_data']);
					if (currentEle.attr(fileNameAttr).trim().split('.').at(-1) == 'pdf') {
						var data_file = currentEle.attr('data');
						self.$el.find('#modalViewDoc').modal('show');
						self.$el.find('#modalViewDoc .embed_data_exp_doc').show();
						self.$el.find('#modalViewDoc .embed_data_exp_doc').attr('src', 'data:application/pdf;base64,' + data_file);
						self.$el.find('#modalViewDoc .embed_data_exp_img').hide();
					} else {
						var data_file = currentEle.attr('data');
						self.$el.find('#modalViewDoc').modal('show');
						self.$el.find('#modalViewDoc .embed_data_exp_doc').hide();
						self.$el.find('#modalViewDoc .embed_data_exp_img').show();
						self.$el.find('#modalViewDoc .embed_data_exp_img').attr('src', 'data:image/jpeg;base64,' + data_file);
					}
				});
			} else {
				if ($(event.currentTarget).attr(fileNameAttr).trim().split('.').at(-1) == 'pdf') {
					var data_file = $(event.currentTarget).attr('data');
					self.$el.find('#modalViewDoc').modal('show');
					self.$el.find('#modalViewDoc .embed_data_exp_doc').show();
					self.$el.find('#modalViewDoc .embed_data_exp_doc').attr('src', 'data:application/pdf;base64,' + data_file);
					self.$el.find('#modalViewDoc .embed_data_exp_img').hide();
				} else {
					var data_file = $(event.currentTarget).attr('data');
					self.$el.find('#modalViewDoc').modal('show');
					self.$el.find('#modalViewDoc .embed_data_exp_doc').hide();
					self.$el.find('#modalViewDoc .embed_data_exp_img').show();
					self.$el.find('#modalViewDoc .embed_data_exp_img').attr('src', 'data:image/jpeg;base64,' + data_file);
				}
			}
		},*/

	company_form_back: function(event){
		var self = this;
		self.do_action({
			type: 'ir.actions.client',
			tag: 'hr.xploria.company.profile.tree.view',
			target: 'current',
			'prev_search_from_form' : self.prev_search_filter_data,
		});
		self.destroy();
	},

	click_duplicate_admin_data_company_profile_form: function(event){
		var self=this;
		self.do_action({
            type: 'ir.actions.client',
            tag: 'hr.xploria.company.profile.duplicate.admin.view',
            target: 'new',
            name: 'Duplicate Admin Tools Data',
            company_id: self.CompanyId,
        },{'on_close': function(e){
            self.start();
        }}).then(function(){
            $(".o_technical_modal.show").addClass("duplicate_admin_modal");
            $(".duplicate_admin_modal").find(".o_action").removeClass("o_action");
        });
	},

	change_res_company_ifsc_code: function(event) {
        var self = this;
        if(self.$el.find('#res_company_ifsc_code').val() != ''){
        $.ajax({
            type: 'GET',
            url: "https://ifsc.razorpay.com/" + self.$el.find('#res_company_ifsc_code').val(),
            success: function(resultData) {
                self.valid_ifsc = true;
                var zipCodeRegex = /\d{6}/;
                var final_address = '';
                resultData['ADDRESS'] = resultData['ADDRESS'].trim(".");
                self.$el.find('#res_company_bank_name').val(resultData['BANK']);
                self.$el.find('#res_company_branch_name').val(resultData['BRANCH']);
                self.$el.find('#ifsc_addr_data').attr('data_address', resultData['ADDRESS'].slice(0, -7)).attr('data_city', resultData['CITY']).attr('data_state', resultData['STATE'])
                var zipcodegroup = zipCodeRegex.exec(resultData['ADDRESS'])
                if(zipcodegroup)
                    var zipcode = zipcodegroup[0]
                else
                    var zipcode = ''
                var address = resultData['ADDRESS'].slice(0, -7) + ` ` + resultData['CITY'] + `, ` + resultData['STATE'];
                var final_address = resultData['ADDRESS'].toUpperCase();
                self.$el.find('#res_company_branch_name_tooltip').attr('data-bs-original-title', address);
                self.$el.find('#res_company_branch_name_tooltip').attr('aria-label', address);
                if(resultData && resultData['STATE']){
                    rpc.query({
                        model: 'res.country.state',
                        method: 'search_read',
                        args: [
                            [
                                ["name", "=ilike", resultData['STATE']]
                            ]
                        ],
                        fields: ['id', 'name','country_id']
                    }).then(function(result) {
                        if (result && result[0]) {
                            final_address = final_address.replace(result[0]['name'], '');
                            final_address = final_address.replace(result[0]['country_id'][1], '');
                            final_address = final_address.replace(zipcode, '');
                            final_address = final_address.replace(resultData['CITY'], '');
                            final_address = final_address.replace(resultData['STATE'], '');
                            var final_adddr_list = final_address.split(' ');
                            var final_address_data = '';
                            $.each(final_adddr_list, function(index, value) {
                                if(value.replace(',','').replace('-','').trim() != ''){
                                if(value.includes(','))
                                    final_address_data = final_address_data + ' ' + value.replace(',','') + ', ';
                                else
                                    final_address_data = final_address_data + ' ' + value;}
                            });
                            self.$el.find('#res_company_bank_address').val(final_address_data.replace(/,\s*$/, ""));
                            var $newOption = $("<option selected='selected'></option>").val(result[0]['name']).text(result[0]['name']);
                            self.$el.find('#res_company_bank_state').append($newOption).trigger('change');
                            var $newOption = $("<option selected='selected'></option>").val(result[0]['country_id'][1]).text(result[0]['country_id'][1]);
                            self.$el.find('#res_company_bank_country').append($newOption).trigger('change');
                        }
                    });
                }
                self.$el.find('#res_company_branch_city').val(resultData['CITY']);
                self.$el.find('#res_company_bank_zipcode').val(zipcode);
            },
            error: function(resultData) {
                if(event.type != 'keyup'){
                    $.toast({
                        text: 'Enter Valid IFSC Code',
                        heading: "Warning",
                        showHideTransition: 'slide',
                        icon: 'error',
                        position: 'top-right',
                        loader: true,
                        stack : 1,
                        hideAfter : 5000,
                        loaderBg: '#FFB91D'
                    });
                }
                self.valid_ifsc = false;
                self.$el.find('#res_company_branch_name_tooltip').attr('data-bs-original-title', '');
                self.$el.find('#res_company_branch_name_tooltip').attr('aria-label', '');
            }
        });
        }
        else{
            self.valid_ifsc = true;
            self.$el.find('#res_company_bank_name').val('');
            self.$el.find('#res_company_branch_name').val('');
            self.$el.find('#ifsc_addr_data').attr('data_address','');
            self.$el.find('#ifsc_addr_data').attr('data_zipcode', '');
            self.$el.find('#res_company_branch_name_tooltip').attr('data-bs-original-title', '');
            self.$el.find('#res_company_branch_name_tooltip').attr('aria-label', '');
        }
    },

	delete_company: function(event){
		var self = this;
		var allow_delete = false;
		var data = {};
		data['record_id'] = parseInt(self.CompanyId);

		swal({
	   		title: "Warning",
			  text: "Do you really want to Delete Company and its related data?",
			  type: "warning",
			  showCancelButton: true,
			  confirmButtonClass: "btn-danger",
			  confirmButtonText: "Yes, Proceed!",
			  closeOnConfirm: true
			},
			function(isconfirm){
			 	if(isconfirm){
					if(data['record_id'] != ''){
						rpc.query({
								model: 'res.company',
								method: 'delete_company_data',
								args:[data],
								//args : [data],
							}).then(function(result){
			                    //framework.unblockUI();
								if(result){
									//swal('Success','Deleted Successfully','success');
                                    $.toast({
                                        heading: 'Success',
                                        text: 'Deleted Successfully',
                                        showHideTransition: 'slide',
                                        icon: 'success',
                                        position: 'top-right',
                                        loader: true,
                                        stack : 1,
                                        hideAfter : 5000,
                                        loaderBg: '#FFB91D'
                                    });
									self.CompanyId = false;
									self.do_action({
										type: 'ir.actions.client',
										tag: 'hr.xploria.company.profile.tree.view',
										target: 'current',
									});
									self.destroy();
								}
								else{
									swal({
									  title:'<h5 style="color:#ffbf00;">Warning on Delete <i class="fa fa-exclamation-triangle"></i></h5>',
									  text: 'Company cannot be deleted as Employee profiles had already been initiated for this company',
									  icon: "error",
									  html:true,
									  button: "Ok!",
									});
                                    /*$.toast({
                                        heading: '<h5 style="color:#ffbf00;">Warning on Delete <i class="fa fa-exclamation-triangle"></i></h5>',
                                        text: 'Company cannot be deleted as Employee profiles had already been initiated for this company',
                                        showHideTransition: 'slide',
                                        icon: 'error',
                                        position: 'top-right',
                                        loader: true,
                                        hideAfter : 5000,
                                        stack: 1,
                                        loaderBg: '#FFB91D'
                                    });*/
									return false;
								}
							});
					}
			 }// isconfirm ends
		});

	},

	save_company_form: function(event){
		var self = this;
		var data = {};
		data['record_id'] = parseInt(self.CompanyId);
		data['company_data'] = self.get_form_data();
		if(self.CompanyId){
			data['sequence_configuration_data'] = self.get_sequence_configuration_data();
		}
		if(data['company_data'] != false && (self.CompanyId ? data['sequence_configuration_data'] != false : true)){
            //framework.blockUI();
			rpc.query({
				model: 'res.company',
				method: 'save_company_data',
				args:[data],
			}).then(function(result){
                //framework.unblockUI();
				if(result['status'] != false){
                    $.toast({
                        heading: 'Success',
                        text: result['message'],
                        showHideTransition: 'slide',
                        icon: 'success',
                        position: 'top-right',
                        loader: true,
                        stack : 1,
                        hideAfter : 5000,
                        loaderBg: '#FFB91D'
                    });
					self.CompanyId = result['data']['record_id'];
					self.do_action({
						type: 'ir.actions.client',
						tag: 'hr.xploria.company.profile.tree.view',
						target: 'current',
					});
					self.destroy();
				}
				else{
					var error_message = '';
					for (var i = 0; i < result['message'].length; i++) {
					   if(result['message'].length==1){
							 error_message += '<li>'+result['message'][0]+'</li> \n\n';
					   }
		 			   else{
							error_message += '<li>'+result['message'][i]+'</li> \n\n';
					   }
				    }
                    if(result && result['data'] && result['data']['record_id'])
                        self.CompanyId = result['data']['record_id'];
					$.toast({
                        heading: 'Validation Error(s) !',
                        text: error_message,
                        showHideTransition: 'slide',
                        icon: 'error',
                        position: 'top-right',
                        loader: true,
                        stack : 1,
                        hideAfter : 5000,
                        loaderBg: '#FFB91D'
                    });
					return false;
				}
			});
		}
	},

	get_sequence_configuration_data : function(event){
		var self = this;
		var error_message='';
		var sequence_data = {};
		var validate_sequence_data = true;
		sequence_data['prefix'] = self.$el.find('#company_sequence_prefix').val();
		sequence_data['number_next'] = parseInt(self.$el.find('#company_sequence_number_next').val());
		sequence_data['number_increment'] = parseInt(self.$el.find('#company_sequence_number_increment').val());
		sequence_data['padding'] = parseInt(self.$el.find('#company_sequence_padding').val());

		if(sequence_data['prefix'].length == 0){
			validate_sequence_data = false;
			error_message += '<li>Please Enter Sequence Prefix Value </li> \n\n';
            self.$el.find('#company_sequence_prefix').addClass('border-danger');
		}
		else{
			self.$el.find('#company_sequence_prefix').removeClass('border-danger');
		}
		if(self.$el.find('#company_sequence_number_next').val().length == 0){
			validate_sequence_data = false;
			error_message += '<li>Please Enter Sequence Next Number Value </li> \n\n';
            self.$el.find('#company_sequence_number_next').addClass('border-danger');
		}
		else{
			self.$el.find('#company_sequence_number_next').removeClass('border-danger');
		}
		if(self.$el.find('#company_sequence_number_increment').val().length == 0){
			validate_sequence_data = false;
			error_message += '<li>Please Enter Sequence Next Increment Value </li> \n\n';
            self.$el.find('#company_sequence_number_increment').addClass('border-danger');
		}
		else{
			self.$el.find('#company_sequence_number_increment').removeClass('border-danger');
		}
		if(self.$el.find('#company_sequence_padding').val().length == 0){
			validate_sequence_data = false;
			error_message += '<li>Please Enter Sequence Padding Value </li> \n\n';
            self.$el.find('#company_sequence_padding').addClass('border-danger');
		}
		else{
			self.$el.find('#company_sequence_padding').removeClass('border-danger');
		}
		if(validate_sequence_data){
			return sequence_data
		}
		else{
			$.toast({
                text: '<div style="text-align:left; text-justify: inter-word;"><ul>'+error_message+'</ul></div>',
                heading: 'Validation Error(s) !',
                showHideTransition: 'slide',
                icon: 'error',
                position: 'top-right',
                loader: true,
                stack : 1,
                hideAfter : 5000,
                loaderBg: '#FFB91D'
            });
			return false;
		}

	},

	get_form_data: function(event){
		var self = this;
		var validation_html='';
    	var check_error=false;
		var validate_company_data=true;
		var error_message='';
    	var form_data ={};
		form_data['name'] = self.$el.find('#company_name').val().trim();
		form_data['alias_name'] = self.$el.find('#company_alias_name').val().trim();
		form_data['street'] = self.$el.find('#company_street').val();
		form_data['street2'] = self.$el.find('#company_street2').val();
		form_data['city'] = self.$el.find('#company_city').val();
		form_data['zip'] = self.$el.find('#company_zip').val();
		if(self.$el.find('#company_currency_id').val())
		    form_data['currency_id'] = parseInt(self.$el.find('#company_currency_id').val());
		if (self.$el.find('#corres_addr_country').val())
			form_data['country_id'] = parseInt(self.$el.find('#corres_addr_country').val());
		if (self.$el.find('#corres_addr_state').val())
			form_data['state_id'] = parseInt(self.$el.find('#corres_addr_state').val());
		form_data['phone'] = self.$el.find('#company_number').val();
		form_data['email'] = self.$el.find('#company_email').val();
		form_data['website'] = self.$el.find('#company_website').val();
		//form_data['sla_days'] = parseInt(self.$el.find('#company_sla_days').val());
		form_data['internal_notes'] = CKEDITOR.instances['internal_notes_editor'].getData();
		form_data['pan_number'] = self.$el.find('#company_pan').val();
		form_data['gst_number'] = self.$el.find('#company_gst').val();
		form_data['email'] = self.$el.find('#company_email').val();
		form_data['phone'] = self.$el.find('#company_phone').val();
		form_data['date_format'] = self.$el.find('#company_date_format').val();
		form_data['primary_color'] = self.$el.find('#company_primary_color').val();
		form_data['report_header_color'] = self.$el.find('#company_report_header_color').val();
		form_data['secondary_color'] = self.$el.find('#company_secondary_color').val();
		//form_data['emp_verification_steps_ids'] = self.$el.find('#emp_verification_steps_id').val();
		//form_data['company_logo'] = self.$el.find('#company_logo').val().split("\\").pop();
		form_data['company_logo'] = self.image;
		form_data['company_logo_name'] = self.image_name;

		form_data['report_header_logo'] = self.report_header_logo;
		form_data['report_header_logo_name'] = self.report_header_logo_name;

		if(self.$el.find('#res_company_ifsc_code').val())
            form_data['ifsc_code'] = self.$el.find('#res_company_ifsc_code').val().trim();
        else
            form_data['ifsc_code'] = self.$el.find('#res_company_ifsc_code').val();
        form_data['bank_name'] = self.$el.find('#res_company_bank_name').val();
        form_data['branch_name'] = self.$el.find('#res_company_branch_name').val();
        form_data['branch_address'] = self.$el.find('#res_company_bank_address').val();
        form_data['branch_city'] = self.$el.find('#res_company_branch_city').val();

        if (self.$el.find('#res_company_bank_state').val())
            form_data['branch_state'] = self.$el.find('#res_company_bank_state').val();
        if (self.$el.find('#res_company_bank_country').val())
            form_data['branch_country'] = self.$el.find('#res_company_bank_country').val();
        form_data['branch_zipcode'] = self.$el.find('#res_company_bank_zipcode').val();
        if(self.$el.find('#res_company_bank_account_name').val())
            form_data['bank_account_number'] = self.$el.find('#res_company_bank_account_name').val().trim();
       else
            form_data['bank_account_number'] = self.$el.find('#res_company_bank_account_name').val();
       if(self.$el.find('#res_company_name_as_per_bank_records').val())
            form_data['name_as_per_bank_records'] = self.$el.find('#res_company_name_as_per_bank_records').val().trim();
        else
            form_data['name_as_per_bank_records'] = self.$el.find('#res_company_name_as_per_bank_records').val();

		if(self.$el.find('.company_favicon_img').attr('data')){
			form_data['favicon'] = self.$el.find('.company_favicon_img').attr('data');
		}
		if(self.image=="hr_xploria/static/src/img/company_placeholder.png") {
			form_data['company_logo'] = false;
		}
		else{
			form_data['company_logo'] = self.image;
		}
		
		var email_regexp = new RegExp("^[a-zA-Z ][a-zA-Z0-9-. ]*$");
		
		if(form_data['name'] == ''){
			validate_company_data=false;
			error_message += '<li>Please Enter Company Name </li> \n\n';
            self.$el.find('#company_name').addClass('border-danger');
		}
		else{
			if(!email_regexp.test(form_data['name'])){
				validate_company_data=false;
				error_message += '<p class="text-warning">Invalid Company Name</p>\n\n<li> Special Characters not allowed except . and - </li>\n\n<li> Company name cannot begin with . or -  </li> \n\n';
                self.$el.find('#company_name').addClass('border-danger');
			}
            else{
                self.$el.find('#company_name').removeClass('border-danger');
            }
			if(form_data['name'].length < 3){
				validate_company_data=false;
				error_message += '<li>Please Enter Valid Company Name </li> \n\n';
                self.$el.find('#company_name').addClass('border-danger');
			}
            else{
                self.$el.find('#company_name').removeClass('border-danger');
            }
		}
		
        if(form_data['pan_number'] && form_data['pan_number'].trim()){
            var pan_regex = /[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
            if(!pan_regex.test(form_data['pan_number'])){      
                validate_company_data=false;
                error_message += '<li>Please Enter Valid PAN Number </li> \n\n';
                self.$el.find('#company_pan').addClass('border-danger');
              }
              else{
                self.$el.find('#company_pan').removeClass('border-danger');
            } 
        }
        else{
			validate_company_data=false;
            error_message += '<li>Please Enter PAN Number </li> \n\n';
            self.$el.find('#company_pan').addClass('border-danger');
		}
        
		if(form_data['alias_name'] == ''){
			validate_company_data=false;
			error_message += '<li>Please Enter Company Alias Name </li> \n\n';
            self.$el.find('#company_alias_name').addClass('border-danger');
		}
		else{
			if(!email_regexp.test(form_data['alias_name'])){
				validate_company_data=false;
				error_message += '<p class="text-warning">Invalid Company Alias Name</p>\n\n<li> Special Characters not allowed except . and - </li>\n\n<li> Company Alias name cannot begin with . or -  </li> \n\n';
                self.$el.find('#company_alias_name').addClass('border-danger');
			}else{
                self.$el.find('#company_alias_name').removeClass('border-danger');
            }
	/*		if(form_data['alias_name'].length < 3){
				validate_company_data=false;
				error_message += '<li>Please Enter Valid Company Alias Name </li> \n\n';
                self.$el.find('#company_alias_name').addClass('border-danger');
			}
            else{
                self.$el.find('#company_alias_name').removeClass('border-danger');
            }*/
		}
		/*if(form_data['email'] != ''){
			if (!(ValidateEmail(form_data['email']))){
					validate_company_data=false;
					error_message += '<li>Please Enter valid Work Email ID </li> \n\n';
			}
		}
		if (form_data['emp_verification_steps_ids'].length == 0) {
		    validate_company_data=false;
			error_message += '<li>Please select Employee Verification Steps </li> \n\n';
		}*/
		if(validate_company_data){
			return form_data;
		}
		else{
				$.toast({
                    text: '<div style="text-align:left; text-justify: inter-word;"><ul>'+error_message+'</ul></div>',
                    heading: 'Validation Error(s) !',
                    showHideTransition: 'slide',
                    icon: 'error',
                    position: 'top-right', 
                    loader: true,
                    stack : 1,  
                    hideAfter : 5000, 
                    loaderBg: '#FFB91D'  
                });
			return false;
		}
	},
	
	company_zipcode_change: function(event){
		var self = this;
		var resultData = {};
		var zipcode = self.$el.find('#company_zip').val();
		
		if (zipcode.length != 0) {
                $.ajax({
		            type: 'POST',
		            url: "https://maps.googleapis.com/maps/api/geocode/json?address=" + zipcode + "&key=AIzaSyCHuFKgLi0e8J1nLhGlS_SKgBgZrJjeOpw",
		            success: function(resultData) {
						//console.log('ResultData',resultData)
						if(resultData['results'].length>0)
						{
							resultData['results'][0]['address_components'].forEach((element) => {
		                            if ($.inArray('locality', element['types']) === 0)
		                                self.$el.find('#company_city').val(element['long_name']);
		                            if ($.inArray('country', element['types']) === 0)
		                                rpc.query({
		                                    model: 'res.country',
		                                    method: 'search_read',
		                                    args: [
		                                        [
		                                            ["name", "=", element['long_name']]
		                                        ]
		                                    ],
		                                    fields: ['id', 'name']
		                                }).then(function(result) {
		                                    if (result && result[0]) {
		                                        var $newOption = $("<option selected='selected'></option>").val(result[0]['id']).text(result[0]['name']);
		                                        self.$el.find('#corres_addr_country').append($newOption).trigger('change');
		                                    }
		                                });
		                            if ($.inArray('administrative_area_level_1', element['types']) === 0)
		                                rpc.query({
		                                    model: 'res.country.state',
		                                    method: 'search_read',
		                                    args: [
		                                        [
		                                            ["name", "=", element['long_name']]
		                                        ]
		                                    ],
		                                    fields: ['id', 'name']
		                                }).then(function(result) {
		                                    if (result && result[0]) {
		                                        var $newOption = $("<option selected='selected'></option>").val(result[0]['id']).text(result[0]['name']);
		                                        self.$el.find('#corres_addr_state').append($newOption).trigger('change');
		                                    }
		                                });
		                        });
						}
					},
					error: function() {
		                //console.log("Error in Geolocation API");
						$.toast({
                            heading: 'Validation Error(s)',
                            text: 'Please Enter Valid Zip Code',
                            showHideTransition: 'slide',
                            icon: 'success',
                            position: 'top-right', 
                            loader: true,  
                            stack : 1,
                            hideAfter : 5000, 
                            loaderBg: '#FFB91D'  
                        });
						return false;
		            }
			});
			}
	},
	
	dpd_load: function(data){
		var self = this;
		var dpds = self.dpds;
		$.each(dpds, function(index) {
		var dpd = dpds[index];
		self.$(dpd.elementId).select9({
	        ajax: {
	            url: function (params) {	
	                return '/FetchDropdownData';
	            },
	            quietMillis: 200,
	            data: function (params) {
	                var query = {
	                       search: params.term, //search term
	                        page: params.page-1 || 0, // page number
	                        fields: dpd.fields,
	                        model: dpd.model,
	                        filterFields: dpd.filter,
	                        operator: dpd.operator,
	                        sorting_field: dpd.sorting_field
	                }
					if(dpd.elementId == '#corres_addr_state'){
                    	query['current_field_id']=dpd.elementId;
                    	query['dependent_value']= parseInt(self.$('#corres_addr_country').val());
                    }
	                // Query parameters will be ?search=[term]&page=[page]
	                return query;
	             },
	            processResults: function(data, params) {
                    var results = [];
                    //var index = 0
                    var total_count = 0;
					var page = params.page || 1;
					var ip_data = jQuery.parseJSON(data)
					total_count = ip_data.total_count
                    return {
                        results: ip_data.results,
						pagination: {
                        	more: (page * 10) < total_count
						}
                    };
                }
	          }
	      });
		});
    },
    
	change_res_employee_tabs_select: function(event){
		//var self = this;
		var sub_label = $(event.currentTarget).find('option:selected').attr("data_sub_label");
		var label = $(event.currentTarget).find('option:selected').attr("data_label");
		$(event.currentTarget).closest('.company_employee_tabs_table_body_row').find('.company_employee_tabs_table_body_row_label_input').val(label);
		$(event.currentTarget).closest('.company_employee_tabs_table_body_row').find('.company_employee_tabs_table_body_row_sub_label_input').val(sub_label);
	},
	
	destroy: function () {
		if (sessionStorage.getItem('company_id') === null) {}else{
        	sessionStorage.removeItem('company_id');
		}
		$('.headerKeyAttributes').empty();
		this._super.apply(this, arguments);
    },
	
});

var company_profile_duplicate_admin_view_action = AbstractAction.extend({
 	init : function(parent, options) {
    	var self=this;
    	self._super(parent, options);
		this.company_id = options.company_id || {};
		this.selectedList = [];
	},

	events: {
	    'click .save_duplicate_company_data': 'click_save_duplicate_company_data',
	},

	start: function(){
		var self=this;
		self.$el.empty().append(QWeb.render('CompanyDuplicateAdminTemplate'));
		console.log(self.company_id, 'company_id');
        setTimeout(function(){
		var dataArray1 = [
            {
                "city": "Template Category",
                "value": "email.template.category"
            }, {
                "city": "Email Template",
                "value": "email.template"
            }, {
                "city": "Leave Type",
                "value": "leave.type"
            }, {
                "city": "Employee Exit Type",
                "value": "employee.exit.type"
            }, {
                "city": "Payslip Components",
                "value": "payslip.components"
            }, {
                "city": "Employee Tax Declaration Components",
                "value": "employee.tax.declarations.components"
            }, {
                "city": "Holiday List",
                "value": "holiday.list.header"
            }, {
                "city": "Company Announcements",
                "value": "company.announcement.messages"
            }, {
                "city": "Document Signature",
                "value": "employee.document.signature"
            }, {
                "city": "Increment Letter Components",
                "value": "increment.letter.components"
            }, {
                "city": "Document Type",
                "value": "document.type"
            }, {
                "city": "Important Contacts",
                "value": "company.important.contacts"
            }, {
                "city": "Company Documents",
                "value": "company.documents"
            }, {
                "city": "Events and Gallery",
                "value": "event.header"
            }
        ];

        /*
        , {
            "city": "Fiscal Period",
            "value": "account.fiscalyear"
        }
        */

        $("#transfer1").transfer({
            "dataArray": dataArray1,
            "itemName": "city",
            "valueName": "value",
            "tabNameText": "Admin Tables",
            "rightTabNameText": "Selected Admin Tables",
            "callable": function (items) {
                console.dir(items);
                self.selectedList = items;
            }
        });
        }, 100);
    },

    click_save_duplicate_company_data: function(event){
        var self = this;
        rpc.query({
		     model: 'res.company',
		     method: 'duplicate_company_data',
		     args:[self.selectedList, self.company_id],
		}).then(function(result){
		    $.toast({
                heading: 'Success',
                text: 'Duplicated Successfully',
                showHideTransition: 'slide',
                icon: 'success',
                position: 'top-right',
                loader: true,
                stack : 1,
                hideAfter : 5000,
                loaderBg: '#FFB91D'
            });
            $('.duplicate_admin_modal').modal('hide');
		});
    },

});

core.action_registry.add('hr.xploria.company.profile.tree.view',company_profile_tree_view_action);
core.action_registry.add('hr.xploria.company.profile.duplicate.admin.view',company_profile_duplicate_admin_view_action);
core.action_registry.add('hr.xploria.company.profile.form.view',company_profile_form_view_action);
/////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

});