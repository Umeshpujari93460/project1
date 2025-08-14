odoo.define('hr_xploria.employees.form16', function(require) {
    "use strict";
    var core = require('web.core');
    var AbstractAction = require('web.AbstractAction');
    var rpc = require('web.rpc');
    var QWeb = core.qweb;
    var ajax = require('web.ajax');
    var session = require('web.session');
    var framework = require('web.framework');
    
    //Employees Form16 Tree View Action
    var hrms_employees_form16_tree_view_action = AbstractAction.extend({
        init: function(parent, options) {
            var self = this;
            self._super(parent, options);
            this.filter_dict = {};
            self.search_data = {
                'order': 'ep.create_date desc',
                'start': 0,
                'length': -1
            };
        },

        events: {
            'click .check_all':'check_all',
            'click .actions_employee_submitted_input': 'click_actions_employee_submitted_input',
            'click .download_employee_form16': 'click_download_employee_form16',
            'click .download_employee_form16s': 'click_download_employee_form16',
            'click .approve_employee_form16s': 'click_approve_employee_form16s',
            'click .view_employee_form16s': 'click_view_employee_form16',
            'click .import_employee_form16': 'click_import_employee_form16',
            'change input[name=form16_status_filter]':'change_form16_status_filter',
            'click .view_employee_form16': 'click_view_employee_form16',
            'click .send_email_employee_form16': 'click_send_email_employee_form16',
            'dragover #employeeForm16DataLabel': 'dragPreventDefault',
            'dragenter #employeeForm16DataLabel': 'dragPreventDefault',
            'drop #employeeForm16DataLabel': 'dragPreventDefault',
            'change .employeeForm16DataClass': 'changeEmployeeForm16DataLabel',
            'click .delete_DocContent':'click_delete_employee_form16_file',
            'click .import_uploaded_employee_form16': 'click_import_uploaded_employee_form16',
            'change #fiscalyear_id' : 'change_fiscalyear_select_filter',
        },

        start: function() {
            var self = this;
            self.$el.empty();
            self.dpds = [{
                    'model': 'account.fiscalyear',
                    'fields': ["id", "code"],
                    'filter': 'code',
                    'operator': 'ilike',
                    'elementId': '#employee_form16_fiscalyear_id',
                    'event': ['keyup'],
                    'sorting_field': ["id"],
                },
                {
                    'model': 'account.fiscalyear',
                    'fields': ["id", "code"],
                    'filter': 'code',
                    'operator': 'ilike',
                    'elementId': '#fiscalyear_id',
                    'event': ['keyup'],
                    'sorting_field': ["id"],
                },
            ];
            rpc.query({
                model: 'employee.form16.details',
                method: 'get_employees_form16_data',
                args: [self.search_data],
            }).then(function(result) {
                $('.headerKeyAttributes').empty().append(QWeb.render('EmployeesForm16TreeHeader',{ 'session': session}));
                var totalRecords = result.count;
                self.fields = ["","employee_internal_id", "employee_name", "month_year",""];
                var main_search = "";
                self.$el.append(QWeb.render('form16ApprovalTreeView', {
                    result: result.data, 'session': session
                }));
                var employees_form16_datatable = self.$el.find("#employees_form16_table").dataTable({
                    paging: true,
                    searching: true,
                    info: true,
                    "bLengthChange" : true,
                    "iDisplayLength": -1,
                    "processing": true,
                    "serverSide": true,
                    order: [[ 1, "desc" ]],
                    lengthMenu: [
			            [10, 25, 50, -1],
			            [10, 25, 50, 'All'],
			        ],
                    "oLanguage": {
                       "sInfo" : " _START_ - _END_ of _TOTAL_ entries", 
                    },
                    "columnDefs": [
                        {
                            'targets': [0],
                            'orderable': false,
                            'searchable': false
                        },
                        {
                            'targets': [4],
                            'orderable': false,
                            'searchable': false
                        }
                    ],
                    fnRowCallback: function(nRow, aData, iDisplayIndex) {
                        return nRow;
                    },
                    
                    // Will show datatable info only if the record count is more than 10
                    "fnDrawCallback": function(oSettings) {
                        if (totalRecords <= 10) {$('.dataTables_paginate').hide();}
                        else{$('.dataTables_paginate').show();}
                        if(totalRecords == 0){$('.dataTables_info').hide();}
                        else{$('.dataTables_info').show();}
                    },
                    
                    "ajax": function(data, callback, settings) {
                        var searchData = {};
                        searchData.start = data.start;
                        searchData.length = data.length;
                        searchData.order = self.fields[data.order[0].column] + ' ' + data.order[0].dir;
                        var filter_dict = {};
                        var dtsr = '';
                        if (data.search.value.length > 0) {
                            dtsr = (self.$el.find('#employees_form16_search_filter').val().trim());
                            //var vall = dtsr.split(',');
                            if(self.$el.find('input:radio[name=form16_status_filter]').is(':checked')){
								filter_dict['status_filter'] = self.$el.find('input:radio[name=form16_status_filter]:checked').val() == 'true' ? 'Initiated' : 'Approved';
							}
							if(self.$el.find('#fiscalyear_id').val()){
								filter_dict['fiscalyear_id'] = self.$el.find('#fiscalyear_id').val();
							}
                            filter_dict['global_search_value'] = (dtsr).trim();
                            searchData.search = JSON.stringify(filter_dict);
                        } else {
							if(self.$el.find('input:radio[name=form16_status_filter]').is(':checked')){
								filter_dict['status_filter'] = self.$el.find('input:radio[name=form16_status_filter]:checked').val() == 'true' ? 'Initiated' : 'Approved';
							}
							if(self.$el.find('#fiscalyear_id').val()){
								filter_dict['fiscalyear_id'] = self.$el.find('#fiscalyear_id').val();
							}
                            filter_dict['global_search_value'] = (dtsr).trim();
                            searchData.search = JSON.stringify(filter_dict);
                        }
                        // replacing quotes to avoid issue in query
                        searchData.search = searchData.search.replace("'", "''");
                        if (self.filter_dict) {
                            $("input[aria-controls=employees_form16_table]").val(self.filter_dict['global_search_value'])
                        }
                        searchData.globalSearch = self.globalSearch;
                        rpc.query({
                            model: 'employee.form16.details',
                            method: 'get_employees_form16_data',
                            args: [searchData],
                        }).then(function(result) {
                            totalRecords = result.count;
                            var resultData = {};
                            resultData['draw'] = data['draw'];
                            resultData['recordsTotal'] = totalRecords;
                            resultData['recordsFiltered'] = totalRecords;
                            resultData['data'] = result.data;
                            callback(resultData);
                       });
                    },
                    
                    createdRow: function(row, data, index) {
                        if (self.filter_dict) {
                            $("input[aria-controls=employees_form16_table]").val(self.filter_dict['global_search_value'])
                        }
                        if (!$(row).hasClass('employees_form16_table_body_row')) {
                            var renRow = QWeb.render('employees_form16s_new_row', {res: data});
                            var newRow = jQuery.parseHTML(renRow)[1].cells;
                            var i = 0;
                            $(row).find('td').each(function() {
                                $(this).html(newRow[i].innerHTML);
                                $(this).attr("style",$(newRow[i]).attr("style")); 
                                i++;
                            });
                            $(row).attr('id', data[0]);
                            $(row).addClass('employees_form16_table_body_row');
                        }
                        var count = 0;
                        $('[data-bs-toggle="tooltip"]').each(function() {
                            var options = {html: true, title: $(this).attr('ttitle')};
                            $(this).tooltip(options);
                        });
                    },
                    
                    deferLoading: totalRecords
                });
                
                self.$el.find('.dataTables_filter input').attr("placeholder", "Search...");
                self.$el.find('.dataTables_filter').hide();
                $('#employees_form16_search_filter').bind('keyup', function(event) {
                    self.filter_dict['global_search_value'] = $('#employees_form16_search_filter').val();
                    var employees_form16_table_search = self.$el.find('#employees_form16_table').DataTable();
				    employees_form16_table_search.search(self.filter_dict).draw();
                });
                self.dpd_load([]);
                if(!self.$el.find('#fiscalyear_id').val()){
					var $option = $("<option selected></option>").val(parseInt(result['default_fiscal_year'][0])).text(result['default_fiscal_year'][1]);
					$('#fiscalyear_id').append($option).trigger('change');
                }
            });
         },
         
         change_fiscalyear_select_filter : function(event){
			var self = this;
			var filter_dict = {};
			filter_dict['fiscalyear_id'] = $(event.currentTarget).val();
			self.filter_dict['global_search_value'] = self.$el.find('#employees_form16_search_filter').val();
			
			var employees_form16_table = self.$el.find('#employees_form16_table').DataTable();
			employees_form16_table.search(filter_dict['fiscalyear_id']).draw();
		},
         
         dpd_load: function(data) {
            var self = this;
            var dpds = self.dpds;
            $.each(dpds, function(index) {
                var dpd = dpds[index];
                if ($(dpd.elementId).closest('.modal-content').length != 0)
                    var dropdownParent = $(dpd.elementId).closest('.modal-content');
                else
                    var dropdownParent = $(document.body)
                self.$(dpd.elementId).select9({
                    ajax: {
                        url: function(params) {
                            return '/FetchDropdownData';
                        },
                        quietMillis: 200,
                        data: function(params) {
                            var query = {
                                search: params.term, //search term
                                page: params.page - 1 || 0, // page number
                                fields: dpd.fields,
                                model: dpd.model,
                                filterFields: dpd.filter,
                                operator: dpd.operator,
                                sorting_field: dpd.sorting_field,
                                current_field_id: dpd.elementId
                            }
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
                    },
                    dropdownParent: dropdownParent
                }).on('select9:opening', function(e) {
                    $(this).data('select9').$dropdown.find(':input.select9-search__field').attr('placeholder', 'Search...');
                });
            });
        },
         
         click_actions_employee_submitted_input: function(event){
                var self = this;
                var ids = self.get_selected_ids();
                if(ids.length > 0){
                    $('.download_form16_header').removeAttr('disabled');
                    $('.approve_form16_header').removeAttr('disabled');
                    $('.view_form16_header').removeAttr('disabled');
                }else{
                    $('.download_form16_header').attr('disabled', true);
                    $('.approve_form16_header').attr('disabled', true);
                    $('.view_form16_header').attr('disabled', true);
                }
            },
         
         check_all: function(event){
                var self = this;
                var check=$('.check_all').prop('checked');
                $('.chk').prop('checked', check);
                var ids = self.get_selected_ids();
                if(ids.length > 0){
                    $('.download_form16_header').removeAttr('disabled');
                    $('.approve_form16_header').removeAttr('disabled');
                    $('.view_form16_header').removeAttr('disabled');
                }else{
                    $('.download_form16_header').attr('disabled', true);
                    $('.approve_form16_header').attr('disabled', true);
                    $('.view_form16_header').attr('disabled', true);
                }
            },
            
            click_import_employee_form16: function(event){
                var self = this;
                self.$el.find("#modalImportForm16").modal("show");
                self.$el.find("#modalImportForm16 .employeeForm16DataDocRowsUL").empty();
                self.$el.find("#modalImportForm16 #employee_form16_fiscalyear_id").val(null).trigger('change');
            },
            
            dragPreventDefault: function(event){
                var self = this;
                event.preventDefault();
                event.stopPropagation();
                if(event.type == 'drop'){
                    self.changeEmployeeForm16DataLabel(event, event.originalEvent.dataTransfer.files);
                }
            },
            
            click_import_uploaded_employee_form16: function(event){
                var self = this;
                var data = {};
                var validation_flag = true;
                data['fiscayear_id'] = self.$el.find('#modalImportForm16 #employee_form16_fiscalyear_id').val();
                if(!data['fiscayear_id']){
                    self.$el.find('#modalImportForm16 #employee_form16_fiscalyear_id > div > span > span.selection > span').addClass('border-danger');
                    $.toast({
                            text: 'Fiscal Year cannot be empty',
                            heading: "Warning",
                            showHideTransition: 'slide',
                            icon: 'error',
                            position: 'top-right', 
                            loader: true,  
                            stack : 1,
                            hideAfter : 5000, 
                            loaderBg: '#FFB91D'  
                        });
                    validation_flag = false;
                }else{
                    self.$el.find('#modalImportForm16 #employee_form16_fiscalyear_id > div > span > span.selection > span').removeClass('border-danger');
                }
                data['zipObj'] = self.$el.find('#modalImportForm16 .employeeForm16DataDocRowsUL .DocContent_doc').attr('data');
                if(!data['zipObj']){
                    $.toast({
                            text: 'Import File not found',
                            heading: "Warning",
                            showHideTransition: 'slide',
                            icon: 'error',
                            position: 'top-right', 
                            loader: true,  
                            stack : 1,
                            hideAfter : 5000, 
                            loaderBg: '#FFB91D'  
                        });
                    validation_flag = false;
                }
                if(validation_flag == true){
                    rpc.query({
                    model: 'employee.form16.details',
                    method: 'import_form16_files',
                    args: [data],
                }).then(function(result) {
                    self.$el.find('#modalViewDoc').modal('hide');
                    self.start();
                });
                }
                
            },
            
            click_delete_employee_form16_file: function(event){
                $(event.currentTarget).parents('.separateDocContent').remove();
                $('.employeeForm16Data_warning').removeClass("text-danger");
            },
            
            changeEmployeeForm16DataLabel: function(event,ipfiles=[]){
                var self = this;
                $(event.currentTarget).parents('.employeeForm16DetailsDiv').find('.employeeForm16Data_warning').show();
                $(event.currentTarget).parents('.employeeForm16DetailsDiv').find(".employeeForm16Data_warning").removeClass("text-danger");
                if(ipfiles && ipfiles.length){
                    var files = ipfiles;
                }
                else{
                    var files = $(event.currentTarget).prop('files');
                }
                var total_length = $(event.currentTarget).parents('.employeeForm16DetailsDiv').find('.separateDocContent').length + files.length;
                if(files && files.length == 1 && total_length == 1){
                    $.each(files, function (i) {
                        var data = {};
                        var reg = /(.*?)\.(zip|rar|7zip)$/i;
                        if(files[i].name.match(reg)){
                            $(event.currentTarget).parents('.employeeForm16DetailsDiv').find('.employeeForm16Data_warning').removeClass("text-danger");
                            var reader = new FileReader();
                            reader.readAsDataURL(files[i]);
                            reader.onload = function(upload) {
                                //if (upload.total <= session.max_file_upload_size) {
                                    $(event.currentTarget).parents('.employeeForm16DetailsDiv').find('.employeeForm16DataDocRows').show();
                                    $(event.currentTarget).parents('.employeeForm16DetailsDiv').find('.employeeForm16Data_warning').removeClass("text-danger");
                                    data['file_name'] = files[i].name;
                                    data['file_type'] = files[i].name.trim().split('.').at(-1).trim();
                                    data['file_size'] = Math.floor(files[i].size/1000);
                                    data['file'] =  upload.target.result.split(',')[1];
                                    //data['file_data_type'] = 'signed_offer_letter'
                                    $(event.currentTarget).parents('.employeeForm16DetailsDiv').find('.employeeForm16DataDocRowsUL').append(QWeb.render('separateViewDocs', {'res':data,'isDelVis':true}))
                               /* } 
                                else{
                                    $(event.currentTarget).parents('.employeeForm16DetailsDiv').find('.employeeForm16Data_warning').addClass("text-danger");
                                }*/
                           }
                       }
                       else{
                            $(event.currentTarget).parents('.employeeForm16DetailsDiv').find('.employeeForm16Data_warning').addClass("text-danger");
                        }
                    });
                }
                else{
                    $(event.currentTarget).parents('.employeeForm16DetailsDiv').find('.employeeForm16Data_warning').addClass("text-danger");
                }
            },
            
            click_view_employee_form16: function(event){
                var self = this;
                var ids = [];
                ids = self.get_selected_ids();
                if(ids.length === 0)
                    ids.push(parseInt($(event.currentTarget).attr('id')));
                rpc.query({
                    model: 'employee.form16.details',
                    method: 'download_form16_file',
                    args: [ids],
                }).then(function(result) {
                    var data_file = result['filecontent'];
                    self.$el.find('#modalViewDoc').modal('show');
                    self.$el.find('#modalViewDoc .embed_data_exp_doc').show();
                    self.$el.find('#modalViewDoc .embed_data_exp_doc').attr('src', 'data:application/pdf;base64,' + data_file);
                    self.$el.find('#modalViewDoc .embed_data_exp_img').hide();
                });
            },
            
            click_send_email_employee_form16: function(event){
                var self = this;
                var ids = [];
                ids = self.get_selected_ids();
                if(ids.length === 0)
                    ids.push(parseInt($(event.currentTarget).attr('id')));
                rpc.query({
                    model: 'employee.form16.details',
                    method: 'send_form16_email',
                    args: [ids],
                }).then(function(result) {
                    $.toast({
                        heading: 'Success',
                        text: 'Email Sent Successfully',
                        showHideTransition: 'slide',
                        icon: 'success',
                        position: 'top-right', 
                        loader: true,  
                        stack : 1,
                        hideAfter : 5000, 
                        loaderBg: '#FFB91D'  
                    });
                });
            },
            
            click_download_employee_form16: function(event){
                var self = this;
                var ids = [];
                ids = self.get_selected_ids();
                if(ids.length === 0)
                    ids.push(parseInt($(event.currentTarget).attr('id')));
                self.do_action({ 
                    'type': 'ir.actions.act_url', 
                    'url': '/download_employee_form16_data?id='+ids, 
                    'nodestroy': true, 
                    'target': 'current',
                    'form16_ids': ids,
                });
            },
            
            click_approve_employee_form16s: function(event){
                var self = this;
                var ids = [];
                ids = self.get_selected_ids();
                 rpc.query({
                    model: 'employee.form16.details',
                    method: 'approve_form16_data',
                    args: [ids],
                }).then(function(result) {
                    $.toast({
                        heading: 'Success',
                        text: 'Approved Successfully',
                        showHideTransition: 'slide',
                        icon: 'success',
                        position: 'top-right', 
                        loader: true,  
                        stack : 1,
                        hideAfter : 5000, 
                        loaderBg: '#FFB91D'  
                    });
                    self.start();
                });
            },
            
            
            get_selected_ids:function(){
                var self=this;          
                var selectedIds=[];
                $('.chk').each(function(element){
                    var element=$(this)[0];
                    if($(element).prop('checked')){
                        selectedIds.push(parseInt(element.id));
                    }
                });     
                return selectedIds;
            },
            
            change_form16_status_filter : function(event){
				var self = this;
				var filter_dict = {};
				filter_dict['status_filter'] = self.$el.find('input:radio[name=form16_status_filter]:checked').val() == 'true' ? 'Initiated' : 'Approved';
				if(filter_dict['status_filter'] == 'Approved'){
                    $('.approve_form16_header').hide();
                }
                else{
                    $('.approve_form16_header').show();
                }
				self.filter_dict['global_search_value'] = self.$el.find('#employees_form16_search_filter').val();
			       
		        var employees_form16_table = self.$el.find('#employees_form16_table').DataTable();
			    if(self.$el.find('input:radio[name=form16_status_filter]').is(':checked')){
					filter_dict['global_search_value'] = self.$el.find('#employees_form16_search_filter').val();
					/*if(self.$el.find('input:radio[name=form16_status_filter]:checked').val() != 'true'){
						self.$el.find('.dataTables_length').hide();
					}
					else{
						self.$el.find('.dataTables_length').show();
					}*/
					employees_form16_table.search(filter_dict['status_filter']).page.len(10).draw();
				}
				else{
					employees_form16_table.search(self.filter_dict).draw();
				}
			},
			
			destroy: function() {
	            $('.headerKeyAttributes').empty();
	            this._super.apply(this, arguments);
	        },
    });
    
     // Add Exteneded Action to Core Registry
    core.action_registry.add('hrms.employees.form16.tree.view', hrms_employees_form16_tree_view_action);
});